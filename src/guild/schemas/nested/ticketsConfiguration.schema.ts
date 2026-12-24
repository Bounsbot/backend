import { Prop, Schema } from '@nestjs/mongoose';

@Schema({ _id: false })
export class TicketsConfiguration {
    @Prop({ type: String, default: null })
    transcriptChannel: string;

    @Prop({ type: Boolean, default: false })
    autoTranscript: boolean;

    @Prop({ type: [String], default: [] })
    roles: string[];

    @Prop({ type: Object, default: {} })
    message: object;

    @Prop({ type: Boolean, default: true })
    ping: boolean;

    @Prop({ type: Boolean, default: false })
    onlineOnly: boolean;

    @Prop({ type: Boolean, default: false })
    requestBeforeOpen: boolean;

    // minutes, 0 = désactivé
    @Prop({ type: Number, default: 0, min: 0, max: 86400 })
    remindAfter: number;

    @Prop({ type: Number, default: 0, min: 0, max: 86400 })
    closeEmpty: number;

    @Prop({ type: Number, default: 0, min: 0, max: 86400 })
    closeSilent: number;

    // date du réglage : l'attente ne compte pas avant
    @Prop({ type: Number, default: 0 })
    followSince: number;

    @Prop({ type: String, default: null })
    category: string;
}
