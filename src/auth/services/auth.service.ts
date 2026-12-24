import { Injectable } from '@nestjs/common';
import {
  AccessTokenResponse,
  UserDetails,
} from '../utils/types';
import { IAuthService } from './interfaces/auth';
import { User, UserDocument } from 'src/users/schemas/user.schema';
import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { discordError } from '../auth.exception';

@Injectable()
export class AuthService implements IAuthService {
  constructor(
    @InjectModel(User.name)
    private user: Model<UserDocument>,
  ) { }

  async getUser(token: string) {
    const response = await fetch('https://discord.com/api/v10/users/@me', {
      headers: {
        authorization: token,
      },
    });
    if (!response.ok) throw discordError(response.status);

    const user = await response.json();

    await this.validateUser({
      identifiant: user.id,
      username: user.username,
      picture: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.webp` : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`,
      email: user.email,
    });

    return user;
  }

  async getTokens(code: string): Promise<AccessTokenResponse> {
    const response = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: process.env.DISCORD_REDIRECT_URI,
      }).toString(),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });
    // sans jeton, ne pas interroger Discord plus loin : trop de refus font bloquer l'adresse du serveur, donc le bot
    if (!response.ok) throw discordError(response.status);

    return response.json();
  }

  async removeToken(token: string) {
    const res = await fetch('https://discord.com/api/v10/oauth2/token/revoke', {
      method: 'POST',
      body: new URLSearchParams({
        token,
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
      }).toString(),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }).then(r => r.json());

    return res;
  }

  async validateUser(details: UserDetails) {
    const { identifiant } = details;
    const user = await this.user.findOne({ identifiant });
    return (user ? this.updateUser(details) : this.createUser(details));
  }

  createUser(details: UserDetails) {
    const userElement = new this.user(details);
    return userElement.save();
  }

  async updateUser(details: UserDetails) {
    await this.user.updateOne({ identifiant: details.identifiant }, { username: details.username, picture: details.picture, email: details.email })
    return this.user.findOne({ identifiant: details.identifiant });
  }
}
