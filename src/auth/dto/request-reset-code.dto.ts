import { IsEmail, MaxLength } from "class-validator";

export class RequestResetCodeDto {
  @IsEmail()
  @MaxLength(200)
  email: string;
}
