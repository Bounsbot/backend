import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventModule } from '../event/event.module';
import { GuildModule } from '../guild/guild.module';
import { AiAccess, AiAccessSchema } from './access.schema';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

/** Bouns'Bot piloté par une IA (Model Context Protocol), réservé au propriétaire du bot */
@Module({
  imports: [EventModule, GuildModule, MongooseModule.forFeature([{ name: AiAccess.name, schema: AiAccessSchema }])],
  controllers: [McpController],
  providers: [McpService],
})
export class McpModule { }
