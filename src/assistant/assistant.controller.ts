import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { RequestUser } from "../auth/jwt.strategy";
import { AssistantService } from "./assistant.service";
import { AssistantChatDto } from "./dto/chat.dto";

@Controller("assistant")
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post("chat")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  chat(@CurrentUser() user: RequestUser, @Body() dto: AssistantChatDto) {
    return this.assistant.chat(user.userId, dto);
  }
}
