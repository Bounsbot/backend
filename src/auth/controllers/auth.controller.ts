import { Controller, Get, Inject, Logger, Post, Query, Req } from '@nestjs/common';
import { AuthService } from '../services/auth.service';
import { EventGateway } from 'src/event/event.gateway';
import { JwtService } from '@nestjs/jwt';
import { BounsbotRequest } from 'src/@types/BounsbotReq';
import { AuthUnauthorizedException } from '../auth.exception';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GuildConfiguration, GuildConfigurationDocument } from 'src/guild/schemas/guildConfiguration.schema';
import { adminGuilds } from '../utils/guilds';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly eventService: EventGateway,
    private readonly jwtService: JwtService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @InjectModel(GuildConfiguration.name) private readonly guildConfiguration: Model<GuildConfigurationDocument>,
  ) { }

  @Get('guilds')
  async getGuilds(@Req() request: BounsbotRequest) {
    const guilds = await adminGuilds(request.discordToken, request.userId, this.cacheManager)
    const present = new Set((await this.eventService.askAll<string[]>('GUILD_HAS', [{ has: guilds.map(guild => guild.id) }])).flat())

    // shard en panne : une configuration enregistrée indique que le bot est sur le serveur
    const silent = guilds.filter(guild => !present.has(guild.id) && !this.eventService.getShardSocket(guild.id)).map(guild => guild.id)
    if (silent.length) (await this.guildConfiguration.distinct('guild', { guild: { $in: silent } })).forEach(id => present.add(id))

    return guilds
      .map(guild => ({ ...guild, bot: present.has(guild.id) }))
      .sort((a, b) => Number(b.bot) - Number(a.bot))
  }

  @Get('user')
  async getUser(@Req() request: BounsbotRequest) {
    const user = await this.authService.getUser(request.discordToken)

    return user;
  }

  @Get('login')
  async login(@Query('code') code: string) {

    if (!code) return {
      success: false,
      message: "Code is missing",
      data: {}
    }

    try {
      const tokenResponseData = await this.authService.getTokens(code);

      const userResult = await this.authService.getUser(`${tokenResponseData?.token_type} ${tokenResponseData?.access_token}`)

      await this.authService.validateOAuth2({
        discordId: userResult.id,
        accessToken: tokenResponseData.access_token,
        refreshToken: tokenResponseData.refresh_token,
      });

      return {
        success: true,
        message: "Logged in",
        data: {
          tokenType: tokenResponseData?.token_type,
          token: this.jwtService.sign({
            token_type: tokenResponseData?.token_type,
            access_token: tokenResponseData?.access_token,
            refresh_token: tokenResponseData?.refresh_token,
            userId: userResult.id,
          }),
          user: userResult
        }
      }

    }
    catch (e) {
      this.logger.error("AUTH login error", e);
      return {
        success: false,
        message: "Error invalid code",
        data: {}
      }
    }
  }

  @Post('logout')
  logout(@Req() request: BounsbotRequest) {

    try {
      const { access_token } = this.jwtService.verify(request.headers.authorization.split(" ")[1]);
      return this.authService.removeToken(access_token);
    }
    catch {
      throw new AuthUnauthorizedException();
    }
  }
}
