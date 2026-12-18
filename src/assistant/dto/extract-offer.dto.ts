import { IsString, MaxLength, MinLength } from "class-validator";

export class ExtractOfferDto {
  @IsString()
  @MinLength(20)
  @MaxLength(12000)
  text: string;
}
