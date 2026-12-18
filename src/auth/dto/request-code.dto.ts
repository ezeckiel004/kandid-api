import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class RequestCodeDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEmail()
  @MaxLength(200)
  email: string;

  @IsString()
  @MinLength(6)
  @MaxLength(200)
  password: string;
}
