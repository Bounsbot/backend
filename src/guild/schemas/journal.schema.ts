import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Qui a changé quoi depuis le site. Le nom des réglages seulement, jamais leur contenu ; effacé tout seul après 90 jours */
@Schema({ collection: 'dashboardlogs', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class Journal {
    @Prop({ required: true }) guildId: string;
    @Prop({ required: true }) userId: string;
    @Prop({ required: true }) action: string;
    @Prop({ type: [String], default: [] }) detail: string[];
}

export const JournalSchema = SchemaFactory.createForClass(Journal);
JournalSchema.index({ guildId: 1, _id: -1 });
JournalSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 });
