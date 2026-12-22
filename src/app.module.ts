import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { CacheModule } from '@nestjs/cache-manager';
import { createKeyv } from '@keyv/redis';
import { HealthModule } from './health/health.module';
import { ScheduleModule } from '@nestjs/schedule';
import { EventModule } from './event/event.module';
import { CommandsModule } from './commands/commands.module';
import { ShardsModule } from './shards/shards.module';
import { LevelsModule } from './levels/levels.module';
import { GuildModule } from './guild/guild.module';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './users/user.module';
import { InfractionsModule } from './infractions/infractions.module';

@Module({
  imports: [
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => ({
        stores: [
          createKeyv(`redis://:${encodeURIComponent(process.env.REDIS_PASSWORD)}@redis:${process.env.REDIS_PORT}`),
        ],
      }),
    }),
    MongooseModule.forRoot(process.env.MONGO_URI),
    ScheduleModule.forRoot(),
    HealthModule,
    CommandsModule,
    ShardsModule,
    LevelsModule,
    GuildModule,
    EventModule,
    AuthModule,
    UserModule,
    InfractionsModule
  ],
  controllers: [AppController],
})
export class AppModule { }
