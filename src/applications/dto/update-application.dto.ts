import { IsIn, IsOptional, IsString, Matches, MinLength } from "class-validator";
import {
  APPLICATION_STATUSES,
  APPLICATION_TYPES,
  type ApplicationStatusValue,
  type ApplicationTypeValue,
} from "./create-application.dto";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class UpdateApplicationDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  organisation?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  role?: string;

  @IsOptional()
  @IsIn(APPLICATION_TYPES)
  type?: ApplicationTypeValue;

  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  status?: ApplicationStatusValue;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @Matches(ISO_DATE)
  sentDate?: string | null;

  @IsOptional()
  @Matches(ISO_DATE)
  deadline?: string | null;

  @IsOptional()
  @Matches(ISO_DATE)
  nextFollowUp?: string | null;

  @IsOptional()
  @IsString()
  notes?: string;
}
