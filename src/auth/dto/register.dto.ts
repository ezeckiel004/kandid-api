import { IsEmail, IsString, Matches, MaxLength } from "class-validator";

export class RegisterDto {
  @IsEmail()
  @MaxLength(200)
  email: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: "Le code doit contenir 6 chiffres." })
  code: string;
}
