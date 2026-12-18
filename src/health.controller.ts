import { Controller, Get } from "@nestjs/common";
import { DbService } from "./db/db.service";

@Controller("health")
export class HealthController {
  constructor(private readonly db: DbService) {}

  @Get()
  async health() {
    try {
      await this.db.query("select 1");
      return { status: "ok", database: "up" };
    } catch {
      return { status: "ok", database: "down" };
    }
  }
}
