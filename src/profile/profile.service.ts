import { BadRequestException, Injectable } from "@nestjs/common";
import { AssistantService } from "../assistant/assistant.service";
import { DbService } from "../db/db.service";
import type { ExtractCvDto } from "./dto/extract-cv.dto";
import type { UpdatePreferencesDto } from "./dto/update-preferences.dto";
import type { UpdateProfileDto } from "./dto/update-profile.dto";

const MAX_CV_BYTES = 5 * 1024 * 1024;

interface ProfileRow {
  name: string;
  email: string;
  city: string;
  target_role: string;
  headline: string;
  phone: string;
  skills: string;
  experience: string;
  education: string;
  languages: string;
  cv_summary: string;
}

interface ProfileView {
  name: string;
  email: string;
  city: string;
  targetRole: string;
  headline: string;
  phone: string;
  skills: string;
  experience: string;
  education: string;
  languages: string;
  cvSummary: string;
}

interface PreferencesRow {
  theme: "light" | "dark";
  notifications: boolean;
  weekly_digest: boolean;
}

const PROFILE_COLUMNS =
  "name, email, city, target_role, headline, phone, skills, experience, education, languages, cv_summary";

const EMPTY_PROFILE: ProfileRow = {
  name: "",
  email: "",
  city: "",
  target_role: "",
  headline: "",
  phone: "",
  skills: "",
  experience: "",
  education: "",
  languages: "",
  cv_summary: "",
};

@Injectable()
export class ProfileService {
  constructor(
    private readonly db: DbService,
    private readonly assistant: AssistantService,
  ) {}

  private mapProfile(row: ProfileRow): ProfileView {
    return {
      name: row.name,
      email: row.email,
      city: row.city,
      targetRole: row.target_role,
      headline: row.headline,
      phone: row.phone ?? "",
      skills: row.skills ?? "",
      experience: row.experience ?? "",
      education: row.education ?? "",
      languages: row.languages ?? "",
      cvSummary: row.cv_summary ?? "",
    };
  }

  private mapPreferences(row: PreferencesRow) {
    return {
      theme: row.theme,
      notifications: row.notifications,
      weeklyDigest: row.weekly_digest,
    };
  }

  async getProfile(userId: string): Promise<ProfileView> {
    const result = await this.db.query<ProfileRow>(
      `select ${PROFILE_COLUMNS} from user_profiles where user_id = $1`,
      [userId],
    );
    return this.mapProfile(result.rows[0] ?? EMPTY_PROFILE);
  }

  private async saveProfile(userId: string, profile: ProfileView): Promise<ProfileView> {
    const result = await this.db.query<ProfileRow>(
      `insert into user_profiles
         (user_id, name, email, city, target_role, headline, phone, skills, experience, education, languages, cv_summary, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
       on conflict (user_id) do update set
         name = excluded.name,
         email = excluded.email,
         city = excluded.city,
         target_role = excluded.target_role,
         headline = excluded.headline,
         phone = excluded.phone,
         skills = excluded.skills,
         experience = excluded.experience,
         education = excluded.education,
         languages = excluded.languages,
         cv_summary = excluded.cv_summary,
         updated_at = now()
       returning ${PROFILE_COLUMNS}`,
      [
        userId,
        profile.name.trim(),
        profile.email.trim().toLowerCase(),
        profile.city.trim(),
        profile.targetRole.trim(),
        profile.headline.trim(),
        profile.phone.trim().slice(0, 40),
        profile.skills.trim().slice(0, 2000),
        profile.experience.trim().slice(0, 6000),
        profile.education.trim().slice(0, 3000),
        profile.languages.trim().slice(0, 300),
        profile.cvSummary.trim().slice(0, 12000),
      ],
    );
    return this.mapProfile(result.rows[0]);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<ProfileView> {
    const existing = await this.getProfile(userId);
    const pick = (value: string | undefined, fallback: string) =>
      value === undefined ? fallback : value.trim();

    return this.saveProfile(userId, {
      name: dto.name.trim().slice(0, 120),
      email: dto.email.trim().toLowerCase().slice(0, 200),
      city: pick(dto.city, existing.city).slice(0, 160),
      targetRole: pick(dto.targetRole, existing.targetRole).slice(0, 160),
      headline: pick(dto.headline, existing.headline).slice(0, 280),
      phone: pick(dto.phone, existing.phone),
      skills: pick(dto.skills, existing.skills),
      experience: pick(dto.experience, existing.experience),
      education: pick(dto.education, existing.education),
      languages: pick(dto.languages, existing.languages),
      cvSummary: pick(dto.cvSummary, existing.cvSummary),
    });
  }

  async importCv(userId: string, dto: ExtractCvDto) {
    const data = dto.data.trim();
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      throw new BadRequestException("Le CV envoyé est invalide.");
    }
    const buffer = Buffer.from(data, "base64");
    if (buffer.length === 0) {
      throw new BadRequestException("Le CV envoyé est vide.");
    }
    if (buffer.length > MAX_CV_BYTES) {
      throw new BadRequestException("Le CV est trop lourd (5 Mo maximum).");
    }

    const cv = await this.assistant.extractCv(buffer, dto.mimeType);
    const existing = await this.getProfile(userId);

    const profile = await this.saveProfile(userId, {
      name: cv.name || existing.name,
      email: existing.email || cv.email,
      city: cv.city || existing.city,
      targetRole: cv.targetRole || existing.targetRole,
      headline: cv.headline || existing.headline,
      phone: cv.phone || existing.phone,
      skills: cv.skills || existing.skills,
      experience: cv.experience || existing.experience,
      education: cv.education || existing.education,
      languages: cv.languages || existing.languages,
      cvSummary: cv.summary || existing.cvSummary,
    });

    return { profile, cv };
  }

  async getPreferences(userId: string) {
    const result = await this.db.query<PreferencesRow>(
      "select theme, notifications, weekly_digest from user_preferences where user_id = $1",
      [userId],
    );
    return this.mapPreferences(
      result.rows[0] ?? { theme: "light", notifications: true, weekly_digest: false },
    );
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const result = await this.db.query<PreferencesRow>(
      `insert into user_preferences (user_id, theme, notifications, weekly_digest, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (user_id) do update set
         theme = excluded.theme,
         notifications = excluded.notifications,
         weekly_digest = excluded.weekly_digest,
         updated_at = now()
       returning theme, notifications, weekly_digest`,
      [userId, dto.theme, dto.notifications ?? true, dto.weeklyDigest ?? false],
    );
    return this.mapPreferences(result.rows[0]);
  }
}
