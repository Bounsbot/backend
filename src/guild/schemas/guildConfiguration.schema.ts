import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document, Types, HydratedDocument } from 'mongoose';
import { DiscordStreak } from './nested/discordStreak.schema';
import { RenameConfiguration } from './nested/renameConfiguration.schema';
import { WelcomeConfiguration } from './nested/welcomeConfiguration.schema';
import { WelcomeRoleConfiguration } from './nested/welcomeRole.schema';
import { XpConfiguration } from './nested/xpConfiguration.schema';
import { PalierConfiguration } from './nested/PalierConfiguration.schema';
import { gainRolesLevelsConfiguration } from './nested/gainRolesLevels.schema';
import { LogsConfiguration } from './nested/logsConfiguration.schema';
import { AutoInfractions } from './nested/autoInfractions.schema';
import { BirthdayConfiguration, GamingConfiguration, MusicChannelConfiguration, SuggestionsConfiguration, VerificationConfiguration } from './nested/community.schema';
import { TicketsConfiguration } from './nested/ticketsConfiguration.schema';

/** Réglages qui changent avec un message ou un salon sur Discord : seul le bot les écrit, par `POST /guilds/bot/:action` */
export const BOT_ONLY = ['counterChannel', 'boostChannel', 'boostMessage', 'statChannels', 'tagRole', 'gaming.channel', 'gaming.message', 'verification.channel', 'verification.message', 'musicChannel.channel', 'musicChannel.message'];

/** Réglages qui font donner des rôles par le bot */
export const GIVES_ROLES = ['welcomeRole', 'gainRolesLevels', 'counterRole', 'discordStreak', 'birthday', 'gaming', 'verification'];

const ChannelRule = new mongoose.Schema({ type: { type: String, enum: ['MEDIA', 'EMOTE', 'SLASHCOMMAND', 'MEDIA_LINK', 'POLL'] } }, { _id: false });

// export type GlobalLevelDocument = GlobalLevel & Document;
export type GuildConfigurationDocument = HydratedDocument<GuildConfiguration>;

@Schema({
  collection: "guildconfigurations",
  timestamps: true,
})
export class GuildConfiguration {
  @Prop({ type: String, unique: true })
  guild: String;

  @Prop({ type: Boolean, default: false })
  sheesh: Boolean;

  @Prop({ type: Boolean, default: false })
  phoneticPun: Boolean;

  @Prop({ type: Boolean, default: false })
  heyreaction: Boolean;

  @Prop({ type: Boolean, default: false })
  rename: Boolean;

  @Prop({ type: Boolean, default: true })
  musique: Boolean;

  @Prop({ type: MusicChannelConfiguration, default: {} })
  musicChannel: MusicChannelConfiguration;

  @Prop({ type: Boolean, default: false })
  voteSkip: Boolean;

  @Prop({ type: Boolean, default: false })
  singlePlayer: Boolean;

  @Prop({ type: Boolean, default: true })
  radio: Boolean;

  @Prop({ type: Boolean, default: true })
  playlist: Boolean;

  @Prop({ type: Boolean, default: true })
  fun: Boolean;

  @Prop({ type: Boolean, default: true })
  game: Boolean;

  @Prop({ type: String, default: "0" })
  chaineTwitch: String;

  @Prop({ type: String, default: "0" })
  idChannelTwitchTchat: String;

  @Prop({ type: Boolean, default: false })
  camDisabled: Boolean;

  @Prop({ type: Array, default: [] })
  camAccessRole: Array<String>;

  @Prop({ type: [String], default: [] })
  camChannels: string[];

  @Prop({ type: Boolean, default: false })
  camStream: Boolean;

  @Prop({ type: Boolean, default: false })
  bitrateUpdate: Boolean;

  @Prop({ type: Boolean, default: true })
  sendAchievement: Boolean;

  @Prop({ type: DiscordStreak, default: {} })
  discordStreak: DiscordStreak;

  @Prop({ type: RenameConfiguration, default: {} })
  renameConfig: RenameConfiguration

  @Prop({ type: String, default: null })
  muteRole: String

  @Prop({ type: WelcomeConfiguration, default: {} })
  welcome: WelcomeConfiguration

  @Prop({ type: String })
  rankCardLink: String

  @Prop({ type: Array<String> })
  rankCardColor: Array<String>

  @Prop({ type: Number })
  rankOverlayOpacity: Number

  @Prop({ type: String })
  rankOverlayColor: String

  @Prop({ type: WelcomeRoleConfiguration, default: {} })
  welcomeRole: WelcomeRoleConfiguration

  @Prop({ type: Map, default: [] })
  reactionChannel: Map<String, Array<String>>

  @Prop({ type: Map, of: [ChannelRule], default: {} })
  channelOnly: Map<string, Array<Object>>

  @Prop({ type: [String], default: [] })
  channelAutoThread: string[]

  @Prop({ type: TicketsConfiguration, default: {} })
  tickets: TicketsConfiguration

  @Prop({ type: Array<gainRolesLevelsConfiguration>, default: [] })
  gainRolesLevels: Array<gainRolesLevelsConfiguration>

  @Prop({ type: String, default: "none", enum: ["none", 'GUILD', 'DM'] })
  gainRolesLevelsSend: String

  @Prop({ type: Boolean, default: false })
  gainRolesLevelsOnlyActualRole: Boolean

  @Prop({ type: String, default: "none", enum: ["none", 'ACTUAL_CHANNEL', 'CUSTOM_CHANNEL', 'DM'] })
  xpMessageType: String

  @Prop({ type: String, default: "0" })
  xpMessageChannel: String

  @Prop({ type: String, default: null })
  xpMessage: String

  @Prop({ type: XpConfiguration, default: {} })
  xpConfig: XpConfiguration

  @Prop({ type: Boolean, default: false })
  oldCommand: Boolean

  @Prop({ type: String, default: null })
  prefix: String

  @Prop({ type: String, default: null })
  counterChannel: String

  @Prop({ type: Boolean, default: false })
  counterAcceptDuplication: Boolean

  @Prop({ type: Boolean, default: false })
  counterAcceptMessage: Boolean

  @Prop({ type: Boolean, default: false })
  counterSendLeaderboard: Boolean

  @Prop({ type: String, default: null })
  boostChannel: String

  @Prop({ type: Array, default: [] })
  statChannels: Array<Object>

  @Prop({ type: String, default: null })
  tagRole: String

  @Prop({ type: BirthdayConfiguration, default: {} })
  birthday: BirthdayConfiguration

  @Prop({ type: SuggestionsConfiguration, default: {} })
  suggestions: SuggestionsConfiguration

  @Prop({ type: GamingConfiguration, default: {} })
  gaming: GamingConfiguration

  @Prop({ type: VerificationConfiguration, default: {} })
  verification: VerificationConfiguration

  @Prop({ type: String, default: null })
  appealChannel: String

  @Prop({ type: PalierConfiguration })
  counterRole: PalierConfiguration

  @Prop({ type: PalierConfiguration })
  counterUser: PalierConfiguration

  @Prop({ type: String, default: null })
  starChannel: String

  @Prop({ type: Number, default: -1 })
  starMinCount: Number

  @Prop({ type: Array, default: [] })
  activityRole: Array<String>

  @Prop({ type: Boolean, default: false })
  activityRoleSendMessage: Boolean

  @Prop({ type: LogsConfiguration, default: {} })
  logs: LogsConfiguration

  @Prop({ type: String, default: null })
  banAppealUrl: String

  @Prop({ type: Number, default: 40, min: 0, max: 100 })
  volumeLevel: Number

  @Prop({
    type: Array<AutoInfractions>, default: []
  })
  autoInfractions: Array<AutoInfractions>
}

export const GuildConfigurationSchema = SchemaFactory.createForClass(GuildConfiguration);
