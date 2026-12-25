import { SESSION_SECONDS } from 'src/auth/utils/session';
import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { GuildController } from './guild.controller';
import { EventModule } from '../event/event.module';
import { GuildService } from './guild.service';
import { MongooseModule } from '@nestjs/mongoose';
import { GuildConfigurationSchema } from './schemas/guildConfiguration.schema';
import { ContentController } from './content.controller';
import { Ticketing, TicketingSchema } from './schemas/ticketing.schema';
import { RecurrentMessage, RecurrentMessageSchema } from './schemas/recurrentMessage.schema';
import { Journal, JournalSchema } from './schemas/journal.schema';
import { AuthGuildAccessMiddleware } from '../auth/auth.middlewars';
import { JwtModule } from '@nestjs/jwt';


@Module({
  imports: [
    EventModule,
    MongooseModule.forFeature([
      { name: 'GuildConfiguration', schema: GuildConfigurationSchema },
      { name: Ticketing.name, schema: TicketingSchema },
      { name: RecurrentMessage.name, schema: RecurrentMessageSchema },
      { name: Journal.name, schema: JournalSchema },
    ]),
    JwtModule.register({
      secret: process.env.SECRET_JWT,
      signOptions: { expiresIn: SESSION_SECONDS },
    }),
  ],
  controllers: [ContentController, GuildController],
  providers: [GuildService],
  exports: [GuildService],
})
export class GuildModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AuthGuildAccessMiddleware)
      .exclude(
        { path: 'guilds/best', method: RequestMethod.ALL },
      )
      .forRoutes('guilds');
  }
}
