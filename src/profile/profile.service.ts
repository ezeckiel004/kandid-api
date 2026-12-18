import { Injectable } from "@nestjs/common";
import { DbService } from "../db/db.service";
import type { UpdatePreferencesDto } from "./dto/update-preferences.dto";
import type { UpdateProfileDto } from "./dto/update-profile.dto";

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
export class ProfileService {
  constructor(private readonly db: DbService) {}

  private mapProfile(row: ProfileRow) {
    return {
      name: row.name,
      email: row.email,
      city: row.city,
      targetRole: row.target_role,
      headline: row.headline,
    };
  }

  private mapPreferences(row: PreferencesRow) {
    return {
      theme: row.theme,
      notifications: row.notifications,
      weeklyDigest: row.weekly_digest,
    };
  }

  async getProfile(userId: string) {
    const result = await this.db.query<ProfileRow>(
      "select name, email, city, target_role, headline from user_profiles where user_id = $1",
      [userId],
    );
    return this.mapProfile(
      result.rows[0] ?? { name: "", email: "", city: "", target_role: "", headline: "" },
    );
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const result = await this.db.query<ProfileRow>(
      `insert into user_profiles (user_id, name, email, city, target_role, headline, updated_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (user_id) do update set
         name = excluded.name,
         email = excluded.email,
         city = excluded.city,
         target_role = excluded.target_role,
         headline = excluded.headline,
         updated_at = now()
       returning name, email, city, target_role, headline`,
      [
        userId,
        dto.name.trim(),
        dto.email.trim().toLowerCase(),
        dto.city?.trim() ?? "",
        dto.targetRole?.trim() ?? "",
        dto.headline?.trim() ?? "",
      ],
    );
    return this.mapProfile(result.rows[0]);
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
