import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Accès de l'IA, réglé seulement depuis Discord (model/aiAccess.js et src/utils/aiPanel.js dans le bot). Ici, on le lit */
@Schema({ collection: 'aiaccesses', versionKey: false })
export class AiAccess {
    /** La personne au nom de qui l'IA agit */
    @Prop({ type: String }) _id: string;
    /** Empreinte sha256 de la clé */
    @Prop({ type: String }) key: string;
    @Prop({ type: Boolean }) enabled: boolean;
    @Prop({ type: Date }) until: Date;
    @Prop({ type: [String] }) guilds: string[];
    @Prop({ type: Date }) usedAt: Date;
}
export const AiAccessSchema = SchemaFactory.createForClass(AiAccess);
