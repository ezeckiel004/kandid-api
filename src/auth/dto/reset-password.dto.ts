import { IsEmail, IsString, Matches, MaxLength, MinLength } from "class-validator";

export class ResetPasswordDto {
  @IsEmail()
  @MaxLength(200)
  email: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: "Le code doit contenir 6 chiffres." })
  code: string;

  @IsString()
  @MinLength(6)
  @MaxLength(200)
  password: string;
}
