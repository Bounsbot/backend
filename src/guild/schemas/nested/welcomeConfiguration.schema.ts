import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Expose } from 'class-transformer';
import { Document } from 'mongoose';
import { isWelcomeCard } from '../../utils/welcomeCard';

@Schema({ _id: false })
class DirectMessageWelcomeConfiguration extends Document {
    @Prop({ type: Boolean, default: false })
    @Expose()
    active: Boolean;

    @Prop({ type: String, default: null })
    @Expose()
    content: String;

    @Prop({
        type: Array<Object>, default: [
            {
                description: "Hello {user} and welcome to the {server}! You are the {membercount} of the server.",
                url: null,
                color: null,
                thumbnail: null,
                image: null,
                title: null,
            },
        ]
    })
    @Expose()
    embeds: Array<Object>;
}

@Schema({ _id: false })
class GuildWelcomeConfiguration extends Document {
    @Prop({ type: Number, default: 0 })
    @Expose()
    design: Number;

    @Prop({ type: Boolean, default: false })
    @Expose()
    active: Boolean;

    @Prop({ type: String, default: "" })
    @Expose()
    content: String;

    @Prop({ type: Boolean, default: false })
    @Expose()
    ping: Boolean;

    @Prop({ type: String, default: null, maxlength: 32 })
    @Expose()
    defaultPseudo: String;

    @Prop({ type: String, default: "0" })
    @Expose()
    channel: String;

    @Prop({ type: String, default: "#D89D20" })
    @Expose()
    colorAmbiance: String;

    @Prop({ type: String, default: "#FFFFFF" })
    @Expose()
    colorText: String;

    @Prop({ type: String, default: "https://i.imgur.com/0QIj93P.png" })
    @Expose()
    background: String;

    /** Visuel créé sur le site, affiché quand `design` vaut 100 */
    @Prop({ type: Object, default: null, validate: isWelcomeCard })
    @Expose()
    custom: Object;
}

@Schema({ _id: false })
export class WelcomeConfiguration extends Document {
    @Prop({ type: DirectMessageWelcomeConfiguration, default: {} })
    @Expose()
    DM: DirectMessageWelcomeConfiguration;

    @Prop({ type: GuildWelcomeConfiguration, default: {} })
    @Expose()
    guild: GuildWelcomeConfiguration;
}


export const WelcomeConfigurationSchema = SchemaFactory.createForClass(WelcomeConfiguration);
