import { IsIn, IsOptional, IsString, Matches, MinLength } from "class-validator";

export const APPLICATION_TYPES = ["emploi", "bourse", "programme"] as const;
export const APPLICATION_STATUSES = [
  "brouillon",
  "envoyee",
  "relancee",
  "entretien",
  "offre",
  "refus",
] as const;

export type ApplicationTypeValue = (typeof APPLICATION_TYPES)[number];
export type ApplicationStatusValue = (typeof APPLICATION_STATUSES)[number];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateApplicationDto {
  @IsString()
  @MinLength(2)
  organisation: string;

  @IsString()
  @MinLength(2)
  role: string;

  @IsIn(APPLICATION_TYPES)
  type: ApplicationTypeValue;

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
