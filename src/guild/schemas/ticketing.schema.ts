import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Tickets écrits par le bot, lus seulement ici */
@Schema({ collection: 'ticketings' })
export class Ticketing {
    @Prop() guildId: string;
    @Prop() channelId: string;
    @Prop() ticketId: string;
    @Prop() userId: string;
    @Prop({ type: String }) claimUserId: string | null;
    @Prop() status: string;
    @Prop({ type: String }) reasonTicket: string | null;
}

export const TicketingSchema = SchemaFactory.createForClass(Ticketing);
