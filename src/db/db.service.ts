import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Pool, QueryResult, QueryResultRow } from "pg";

const SCHEMA_SQL = `
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists user_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  city text not null default '',
  target_role text not null default '',
  headline text not null default '',
  phone text not null default '',
  skills text not null default '',
  experience text not null default '',
  education text not null default '',
  languages text not null default '',
  cv_summary text not null default '',
  updated_at timestamptz not null default now()
);

alter table user_profiles add column if not exists phone text not null default '';
alter table user_profiles add column if not exists skills text not null default '';
alter table user_profiles add column if not exists experience text not null default '';
alter table user_profiles add column if not exists education text not null default '';
alter table user_profiles add column if not exists languages text not null default '';
alter table user_profiles add column if not exists cv_summary text not null default '';

create table if not exists user_preferences (
  user_id uuid primary key references users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  notifications boolean not null default true,
  weekly_digest boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  organisation text not null,
  role text not null,
  type text not null check (type in ('emploi', 'bourse', 'programme')),
  status text not null default 'brouillon' check (status in ('brouillon', 'envoyee', 'relancee', 'entretien', 'offre', 'refus')),
  location text not null default '',
  sent_date date,
  deadline date,
  next_follow_up date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_user_id_idx on applications(user_id);

create table if not exists email_verifications (
  email text primary key,
  name text not null,
  password_hash text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  last_sent_at timestamptz not null default now()
);

create table if not exists password_resets (
  email text primary key,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  last_sent_at timestamptz not null default now()
);
`;

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DbService.name);
  readonly pool: Pool;

  constructor(config: ConfigService) {
    const connectionString = config.get<string>("DATABASE_URL");
    if (!connectionString) {
      throw new Error("DATABASE_URL est manquant.");
    }
    const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
    this.pool = new Pool({
      connectionString,
      max: 5,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    this.pool.on("error", (error) => {
      this.logger.error(`Erreur PostgreSQL : ${error.message}`);
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.pool.query(SCHEMA_SQL);
      this.logger.log("Schéma PostgreSQL vérifié.");
    } catch (error) {
      this.logger.error(
        `Initialisation du schéma impossible : ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, values);
  }
}
