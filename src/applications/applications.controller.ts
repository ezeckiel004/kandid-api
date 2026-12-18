import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { RequestUser } from "../auth/jwt.strategy";
import { ApplicationsService } from "./applications.service";
import { CreateApplicationDto } from "./dto/create-application.dto";
import { UpdateApplicationDto } from "./dto/update-application.dto";

@Controller("applications")
@UseGuards(JwtAuthGuard)
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  async list(@CurrentUser() user: RequestUser) {
    const applications = await this.applications.list(user.userId);
    return { applications };
  }

  @Post()
  async create(@CurrentUser() user: RequestUser, @Body() dto: CreateApplicationDto) {
    const application = await this.applications.create(user.userId, dto);
    return { application };
  }

  @Patch(":id")
  async update(
    @CurrentUser() user: RequestUser,
    @Param("id") id: string,
    @Body() dto: UpdateApplicationDto,
  ) {
    const application = await this.applications.update(user.userId, id, dto);
    return { application };
  }

  @Delete(":id")
  async remove(@CurrentUser() user: RequestUser, @Param("id") id: string) {
    return this.applications.remove(user.userId, id);
  }
}
