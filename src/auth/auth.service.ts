import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { createHash, randomInt } from "crypto";
import { DbService } from "../db/db.service";
import { MailService } from "../mail/mail.service";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";
import type { RequestCodeDto } from "./dto/request-code.dto";
import type { RequestResetCodeDto } from "./dto/request-reset-code.dto";
import type { ResetPasswordDto } from "./dto/reset-password.dto";

const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
}

interface ProfileRow {
  name: string;
  email: string;
  city: string;
  target_role: string;
  headline: string;
  phone?: string;
  skills?: string;
  experience?: string;
  education?: string;
  languages?: string;
  cv_summary?: string;
}

interface PreferencesRow {
  theme: "light" | "dark";
  notifications: boolean;
  weekly_digest: boolean;
}

interface PendingRow {
  email: string;
  name: string;
  password_hash: string;
  code_hash: string;
  attempts: number;
  expired: boolean;
  retry_after: number;
}

interface ResetRow {
  code_hash: string;
  attempts: number;
  expired: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DbService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  private sign(user: { id: string; email: string }): string {
    return this.jwt.sign({ sub: user.id, email: user.email });
  }

  private hashCode(email: string, code: string, purpose: "register" | "reset" = "register"): string {
    const secret = this.config.get<string>("JWT_SECRET") ?? "kandid-dev-secret";
    return createHash("sha256").update(`${secret}:${purpose}:${email}:${code}`).digest("hex");
  }

  async requestRegisterCode(dto: RequestCodeDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    const existing = await this.db.query<{ id: string }>("select id from users where email = $1", [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw new ConflictException("Un compte existe déjà avec cet email.");
    }

    const pending = await this.db.query<{ retry_after: number }>(
      `select greatest(0, ceil(extract(epoch from (last_sent_at + interval '${RESEND_COOLDOWN_SECONDS} seconds' - now()))))::int as retry_after
       from email_verifications where email = $1`,
      [email],
    );
    const waitSeconds = pending.rows[0]?.retry_after ?? 0;
    if (waitSeconds > 0) {
      throw new HttpException(
        `Un code vient d'être envoyé. Réessayez dans ${waitSeconds} secondes.`,
        429,
      );
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = this.hashCode(email, code);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    await this.db.query(
      `insert into email_verifications (email, name, password_hash, code_hash, attempts, expires_at, last_sent_at)
       values ($1, $2, $3, $4, 0, now() + interval '${CODE_TTL_MINUTES} minutes', now())
       on conflict (email) do update set
         name = excluded.name,
         password_hash = excluded.password_hash,
         code_hash = excluded.code_hash,
         attempts = 0,
         expires_at = excluded.expires_at,
         last_sent_at = now()`,
      [email, name, passwordHash, codeHash],
    );

    await this.db
      .query("delete from email_verifications where expires_at < now() - interval '1 day'")
      .catch(() => undefined);

    try {
      await this.mail.sendVerificationCode(email, name, code, CODE_TTL_MINUTES);
    } catch (error) {
      await this.db
        .query("delete from email_verifications where email = $1 and code_hash = $2", [email, codeHash])
        .catch(() => undefined);
      throw error;
    }

    return {
      sent: true,
      expiresInMinutes: CODE_TTL_MINUTES,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const code = dto.code.trim();

    const pendingResult = await this.db.query<PendingRow>(
      `select email, name, password_hash, code_hash, attempts,
              (expires_at <= now()) as expired,
              greatest(0, ceil(extract(epoch from (last_sent_at + interval '${RESEND_COOLDOWN_SECONDS} seconds' - now()))))::int as retry_after
       from email_verifications where email = $1`,
      [email],
    );
    const pending = pendingResult.rows[0];
    if (!pending) {
      throw new BadRequestException("Aucun code en attente pour cet email. Demandez un nouveau code.");
    }
    if (pending.expired) {
      await this.db.query("delete from email_verifications where email = $1", [email]);
      throw new BadRequestException("Ce code a expiré. Demandez un nouveau code.");
    }
    if (pending.attempts >= MAX_ATTEMPTS) {
      await this.db.query("delete from email_verifications where email = $1", [email]);
      throw new BadRequestException("Trop de tentatives. Demandez un nouveau code.");
    }

    if (this.hashCode(email, code) !== pending.code_hash) {
      await this.db.query(
        "update email_verifications set attempts = attempts + 1 where email = $1",
        [email],
      );
      const remaining = MAX_ATTEMPTS - pending.attempts - 1;
      throw new BadRequestException(
        remaining > 0
          ? `Code incorrect. Il vous reste ${remaining} tentative${remaining > 1 ? "s" : ""}.`
          : "Code incorrect. Demandez un nouveau code.",
      );
    }

    let user: UserRow;
    try {
      const created = await this.db.query<UserRow>(
        "insert into users (email, password_hash, name) values ($1, $2, $3) returning id, email, name",
        [email, pending.password_hash, pending.name],
      );
      user = created.rows[0];
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "23505") {
        await this.db.query("delete from email_verifications where email = $1", [email]);
        throw new ConflictException("Un compte existe déjà avec cet email.");
      }
      throw error;
    }

    await this.db.query("delete from email_verifications where email = $1", [email]);

    await this.db.query(
      "insert into user_profiles (user_id, name, email) values ($1, $2, $3)",
      [user.id, user.name, email],
    );
    await this.db.query("insert into user_preferences (user_id) values ($1)", [user.id]);

    return {
      token: this.sign(user),
      user: { id: user.id, name: user.name, email: user.email },
    };
  }

  async requestPasswordResetCode(dto: RequestResetCodeDto) {
    const email = dto.email.trim().toLowerCase();
    const generic = {
      sent: true,
      expiresInMinutes: CODE_TTL_MINUTES,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    };

    const users = await this.db.query<{ id: string; name: string }>(
      "select id, name from users where email = $1",
      [email],
    );
    const user = users.rows[0];
    if (!user) {
      return generic;
    }

    const pending = await this.db.query<{ retry_after: number }>(
      `select greatest(0, ceil(extract(epoch from (last_sent_at + interval '${RESEND_COOLDOWN_SECONDS} seconds' - now()))))::int as retry_after
       from password_resets where email = $1`,
      [email],
    );
    const waitSeconds = pending.rows[0]?.retry_after ?? 0;
    if (waitSeconds > 0) {
      throw new HttpException(
        `Un code vient d'être envoyé. Réessayez dans ${waitSeconds} secondes.`,
        429,
      );
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = this.hashCode(email, code, "reset");

    await this.db.query(
      `insert into password_resets (email, code_hash, attempts, expires_at, last_sent_at)
       values ($1, $2, 0, now() + interval '${CODE_TTL_MINUTES} minutes', now())
       on conflict (email) do update set
         code_hash = excluded.code_hash,
         attempts = 0,
         expires_at = excluded.expires_at,
         last_sent_at = now()`,
      [email, codeHash],
    );

    await this.db
      .query("delete from password_resets where expires_at < now() - interval '1 day'")
      .catch(() => undefined);

    try {
      await this.mail.sendPasswordResetCode(email, user.name, code, CODE_TTL_MINUTES);
    } catch (error) {
      await this.db
        .query("delete from password_resets where email = $1 and code_hash = $2", [email, codeHash])
        .catch(() => undefined);
      throw error;
    }

    return generic;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const code = dto.code.trim();

    const pendingResult = await this.db.query<ResetRow>(
      `select code_hash, attempts, (expires_at <= now()) as expired
       from password_resets where email = $1`,
      [email],
    );
    const pending = pendingResult.rows[0];
    if (!pending) {
      throw new BadRequestException("Aucun code en attente pour cet email. Demandez un nouveau code.");
    }
    if (pending.expired) {
      await this.db.query("delete from password_resets where email = $1", [email]);
      throw new BadRequestException("Ce code a expiré. Demandez un nouveau code.");
    }
    if (pending.attempts >= MAX_ATTEMPTS) {
      await this.db.query("delete from password_resets where email = $1", [email]);
      throw new BadRequestException("Trop de tentatives. Demandez un nouveau code.");
    }

    if (this.hashCode(email, code, "reset") !== pending.code_hash) {
      await this.db.query("update password_resets set attempts = attempts + 1 where email = $1", [
        email,
      ]);
      const remaining = MAX_ATTEMPTS - pending.attempts - 1;
      throw new BadRequestException(
        remaining > 0
          ? `Code incorrect. Il vous reste ${remaining} tentative${remaining > 1 ? "s" : ""}.`
          : "Code incorrect. Demandez un nouveau code.",
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const updated = await this.db.query(
      "update users set password_hash = $2 where email = $1",
      [email, passwordHash],
    );
    await this.db.query("delete from password_resets where email = $1", [email]);

    if (!updated.rowCount) {
      throw new BadRequestException("Aucun compte n'est associé à cet email.");
    }

    return { reset: true };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const result = await this.db.query<UserRow>(
      "select id, email, name, password_hash from users where email = $1",
      [email],
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(dto.password, user.password_hash))) {
      throw new UnauthorizedException("Email ou mot de passe incorrect.");
    }

    return {
      token: this.sign(user),
      user: { id: user.id, name: user.name, email: user.email },
    };
  }

  async me(userId: string) {
    const users = await this.db.query<{ id: string; name: string; email: string }>(
      "select id, name, email from users where id = $1",
      [userId],
    );
    const user = users.rows[0];
    if (!user) {
      throw new UnauthorizedException("Session expirée.");
    }

    await this.db.query(
      "insert into user_profiles (user_id, name, email) values ($1, $2, $3) on conflict (user_id) do nothing",
      [user.id, user.name, user.email],
    );
    await this.db.query(
      "insert into user_preferences (user_id) values ($1) on conflict (user_id) do nothing",
      [user.id],
    );

    const profiles = await this.db.query<ProfileRow>(
      "select name, email, city, target_role, headline, phone, skills, experience, education, languages, cv_summary from user_profiles where user_id = $1",
      [user.id],
    );
    const prefs = await this.db.query<PreferencesRow>(
      "select theme, notifications, weekly_digest from user_preferences where user_id = $1",
      [user.id],
    );
    const profile = profiles.rows[0];
    const preferences = prefs.rows[0];

    return {
      user: { id: user.id, name: user.name, email: user.email },
      profile: {
        name: profile?.name ?? user.name,
        email: profile?.email ?? user.email,
        city: profile?.city ?? "",
        targetRole: profile?.target_role ?? "",
        headline: profile?.headline ?? "",
        phone: profile?.phone ?? "",
        skills: profile?.skills ?? "",
        experience: profile?.experience ?? "",
        education: profile?.education ?? "",
        languages: profile?.languages ?? "",
        cvSummary: profile?.cv_summary ?? "",
      },
      preferences: {
        theme: preferences?.theme ?? "light",
        notifications: preferences?.notifications ?? true,
        weeklyDigest: preferences?.weekly_digest ?? false,
      },
    };
  }
}
