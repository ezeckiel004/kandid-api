import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { RequestUser } from "../auth/jwt.strategy";
import { ExtractCvDto } from "./dto/extract-cv.dto";
import { UpdatePreferencesDto } from "./dto/update-preferences.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { ProfileService } from "./profile.service";

@Controller()
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get("profile")
  async getProfile(@CurrentUser() user: RequestUser) {
    return { profile: await this.profile.getProfile(user.userId) };
  }

  @Put("profile")
  async updateProfile(@CurrentUser() user: RequestUser, @Body() dto: UpdateProfileDto) {
    return { profile: await this.profile.updateProfile(user.userId, dto) };
  }

  @Post("profile/cv")
  @HttpCode(200)
  async importCv(@CurrentUser() user: RequestUser, @Body() dto: ExtractCvDto) {
    return this.profile.importCv(user.userId, dto);
  }

  @Get("preferences")
  async getPreferences(@CurrentUser() user: RequestUser) {
    return { preferences: await this.profile.getPreferences(user.userId) };
  }

  @Put("preferences")
  async updatePreferences(@CurrentUser() user: RequestUser, @Body() dto: UpdatePreferencesDto) {
    return { preferences: await this.profile.updatePreferences(user.userId, dto) };
  }
}
