import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

/** Même collection que le bot, qui la relit chaque minute */
@Schema({ collection: 'recurrentmessages' })
export class RecurrentMessage {
    @Prop({ required: true }) guildId: string;
    @Prop({ required: true }) channelId: string;
    @Prop() content: string;
    @Prop({ type: Array, default: [] }) embeds: object[];
    @Prop({ type: Array, default: [] }) buttons: object[];
    @Prop({ type: [String], enum: DAYS }) days: string[];
    /** Envoyé une seule fois à ce moment-là, puis supprimé par le bot. `days` est alors vide */
    @Prop() date?: Date;
    @Prop({ required: true }) hour: number;
    @Prop({ required: true }) minute: number;
    @Prop({ default: false }) ignoreDuplicates: boolean;
    @Prop({ default: true }) isActive: boolean;
    @Prop({ default: 0 }) retryCount: number;
}

export const RecurrentMessageSchema = SchemaFactory.createForClass(RecurrentMessage);
