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

    @Prop({ type: String, default: null })
    category: string;
}
