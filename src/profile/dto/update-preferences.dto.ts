import { IsBoolean, IsIn, IsOptional } from "class-validator";

export class UpdatePreferencesDto {
  @IsIn(["light", "dark"])
  theme: "light" | "dark";

  @IsOptional()
  @IsBoolean()
  notifications?: boolean;

  @IsOptional()
  @IsBoolean()
  weeklyDigest?: boolean;
}
