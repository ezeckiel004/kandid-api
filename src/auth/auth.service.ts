import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { DbService } from "../db/db.service";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";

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
}

interface PreferencesRow {
  theme: "light" | "dark";
  notifications: boolean;
  weekly_digest: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DbService,
    private readonly jwt: JwtService,
  ) {}

  private sign(user: { id: string; email: string }): string {
    return this.jwt.sign({ sub: user.id, email: user.email });
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    const existing = await this.db.query<{ id: string }>("select id from users where email = $1", [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw new ConflictException("Un compte existe déjà avec cet email.");
    }

    const hash = await bcrypt.hash(dto.password, 10);
    const created = await this.db.query<UserRow>(
      "insert into users (email, password_hash, name) values ($1, $2, $3) returning id, email, name",
      [email, hash, name],
    );
    const user = created.rows[0];

    await this.db.query(
      "insert into user_profiles (user_id, name, email) values ($1, $2, $3)",
      [user.id, name, email],
    );
    await this.db.query("insert into user_preferences (user_id) values ($1)", [user.id]);

    return {
      token: this.sign(user),
      user: { id: user.id, name: user.name, email: user.email },
    };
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
      "select name, email, city, target_role, headline from user_profiles where user_id = $1",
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
      },
      preferences: {
        theme: preferences?.theme ?? "light",
        notifications: preferences?.notifications ?? true,
        weeklyDigest: preferences?.weekly_digest ?? false,
      },
    };
  }
}
