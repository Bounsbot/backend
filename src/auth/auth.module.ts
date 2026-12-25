import { SESSION_SECONDS } from 'src/auth/utils/session';
import { MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import { AccountController } from './controllers/account.controller';
import { AuthController } from './controllers/auth.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { UserSchema } from 'src/users/schemas/user.schema';
import { AuthService } from './services/auth.service';
import { EventModule } from 'src/event/event.module';
import { JwtModule } from '@nestjs/jwt';
import { GuildConfigurationSchema } from 'src/guild/schemas/guildConfiguration.schema';
import { AuthMiddleware } from './auth.middlewars';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'User', schema: UserSchema },
      { name: 'GuildConfiguration', schema: GuildConfigurationSchema }
    ]),
    EventModule,
    JwtModule.register({
      secret: process.env.SECRET_JWT,
      signOptions: { expiresIn: SESSION_SECONDS },
    }),
  ],
  controllers: [AuthController, AccountController],
  providers: [
    AuthService,
  ],
})
export class AuthModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AuthMiddleware)
      .exclude(
        { path: 'auth/login', method: RequestMethod.ALL },
        { path: 'auth/status', method: RequestMethod.ALL },
        { path: 'auth/logout', method: RequestMethod.ALL },
      )
      .forRoutes('auth', 'account');
  }
}
