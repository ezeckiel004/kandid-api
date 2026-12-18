import { Module } from "@nestjs/common";
import { AssistantModule } from "../assistant/assistant.module";
import { AuthModule } from "../auth/auth.module";
import { ProfileController } from "./profile.controller";
import { ProfileService } from "./profile.service";

@Module({
  imports: [AuthModule, AssistantModule],
  controllers: [ProfileController],
  providers: [ProfileService],
})
export class ProfileModule {}
