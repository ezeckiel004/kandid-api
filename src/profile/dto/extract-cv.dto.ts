import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class ExtractCvDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fileName?: string;

  @IsIn(["application/pdf", "image/jpeg", "image/png", "image/webp"])
  mimeType: "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

  @IsString()
  @MaxLength(7500000)
  data: string;
}
