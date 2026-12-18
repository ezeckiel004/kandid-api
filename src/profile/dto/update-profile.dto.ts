import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEmail()
  @MaxLength(200)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  targetRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  skills?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  experience?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  education?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  languages?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12000)
  cvSummary?: string;
}
