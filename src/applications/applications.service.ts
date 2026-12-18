import { Injectable, NotFoundException } from "@nestjs/common";
import { DbService } from "../db/db.service";
import type { CreateApplicationDto } from "./dto/create-application.dto";
import type { UpdateApplicationDto } from "./dto/update-application.dto";

interface ApplicationRow {
  id: string;
  organisation: string;
  role: string;
  type: "emploi" | "bourse" | "programme";
  status: "brouillon" | "envoyee" | "relancee" | "entretien" | "offre" | "refus";
  location: string;
  sent_date: Date | string | null;
  deadline: Date | string | null;
  next_follow_up: Date | string | null;
  notes: string;
}

function toIsoDate(value: Date | string | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

function mapRow(row: ApplicationRow) {
  return {
    id: row.id,
    organisation: row.organisation,
    role: row.role,
    type: row.type,
    status: row.status,
    location: row.location,
    sentDate: toIsoDate(row.sent_date),
    deadline: toIsoDate(row.deadline),
    nextFollowUp: toIsoDate(row.next_follow_up),
    notes: row.notes,
  };
}

const COLUMNS = "id, organisation, role, type, status, location, sent_date, deadline, next_follow_up, notes";

@Injectable()
export class ApplicationsService {
  constructor(private readonly db: DbService) {}

  async list(userId: string) {
    const result = await this.db.query<ApplicationRow>(
      `select ${COLUMNS} from applications where user_id = $1 order by created_at desc`,
      [userId],
    );
    return result.rows.map(mapRow);
  }

  async create(userId: string, dto: CreateApplicationDto) {
    const result = await this.db.query<ApplicationRow>(
      `insert into applications
         (user_id, organisation, role, type, status, location, sent_date, deadline, next_follow_up, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning ${COLUMNS}`,
      [
        userId,
        dto.organisation.trim(),
        dto.role.trim(),
        dto.type,
        dto.status ?? "brouillon",
        dto.location?.trim() ?? "",
        dto.sentDate ?? null,
        dto.deadline ?? null,
        dto.nextFollowUp ?? null,
        dto.notes?.trim() ?? "",
      ],
    );
    return mapRow(result.rows[0]);
  }

  async update(userId: string, id: string, dto: UpdateApplicationDto) {
    const existing = await this.db.query<ApplicationRow>(
      `select ${COLUMNS} from applications where id = $1 and user_id = $2`,
      [id, userId],
    );
    if (!existing.rows[0]) {
      throw new NotFoundException("Candidature introuvable.");
    }

    const result = await this.db.query<ApplicationRow>(
      `update applications set
         organisation = $3,
         role = $4,
         type = $5,
         status = $6,
         location = $7,
         sent_date = $8,
         deadline = $9,
         next_follow_up = $10,
         notes = $11,
         updated_at = now()
       where id = $1 and user_id = $2
       returning ${COLUMNS}`,
      [
        id,
        userId,
        dto.organisation !== undefined ? dto.organisation.trim() : existing.rows[0].organisation,
        dto.role !== undefined ? dto.role.trim() : existing.rows[0].role,
        dto.type ?? existing.rows[0].type,
        dto.status ?? existing.rows[0].status,
        dto.location !== undefined ? dto.location.trim() : existing.rows[0].location,
        dto.sentDate !== undefined ? dto.sentDate : existing.rows[0].sent_date,
        dto.deadline !== undefined ? dto.deadline : existing.rows[0].deadline,
        dto.nextFollowUp !== undefined ? dto.nextFollowUp : existing.rows[0].next_follow_up,
        dto.notes !== undefined ? dto.notes.trim() : existing.rows[0].notes,
      ],
    );
    return mapRow(result.rows[0]);
  }

  async remove(userId: string, id: string) {
    const result = await this.db.query<{ id: string }>(
      "delete from applications where id = $1 and user_id = $2 returning id",
      [id, userId],
    );
    if (!result.rows[0]) {
      throw new NotFoundException("Candidature introuvable.");
    }
    return { deleted: true };
  }
}
