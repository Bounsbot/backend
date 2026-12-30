import { Prop, Schema } from '@nestjs/mongoose';

/** Réglages lus et écrits par le bot, voir model/guildConfig.js de son côté */
@Schema({ _id: false })
export class BirthdayConfiguration {
    @Prop({ type: String, default: null })
    channel: string;

    @Prop({ type: String, default: null })
    role: string;

    @Prop({ type: String, default: null, maxlength: 1000 })
    message: string;
}

/** Écrit par le bot seulement, voir sound/musicChannel.js de son côté */
@Schema({ _id: false })
export class MusicChannelConfiguration {
    @Prop({ type: String, default: null })
    channel: string;

    @Prop({ type: String, default: null })
    message: string;
}

@Schema({ _id: false })
export class SuggestionsConfiguration {
    @Prop({ type: String, default: null })
    channel: string;

    @Prop({ type: Boolean, default: true })
    thread: boolean;
}

@Schema({ _id: false })
class GamingRole {
    /** vide : n'importe quel jeu */
    @Prop({ type: String, default: "", maxlength: 100 })
    game: string;

    @Prop({ type: String, required: true })
    roleId: string;
}

@Schema({ _id: false })
export class GamingConfiguration {
    @Prop({ type: String, default: null })
    channel: string;

    @Prop({ type: String, default: null })
    message: string;

    @Prop({ type: [GamingRole], default: [], validate: (roles: unknown[]) => roles.length <= 25 })
    roles: GamingRole[];
}

@Schema({ _id: false })
export class VerificationConfiguration {
    @Prop({ type: String, default: null })
    role: string;

    @Prop({ type: String, default: null })
    channel: string;

    @Prop({ type: String, default: null })
    message: string;

    @Prop({ type: String, default: null, maxlength: 200 })
    title: string;

    @Prop({ type: String, default: null, maxlength: 2000 })
    text: string;

    @Prop({ type: String, default: null, maxlength: 300 })
    question: string;

    @Prop({ type: [String], default: [] })
    answers: string[];

    /** jours */
    @Prop({ type: Number, default: 0, min: 0, max: 365 })
    minAge: number;
}
