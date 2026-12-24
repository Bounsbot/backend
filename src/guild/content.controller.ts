import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { BounsbotRequest } from '../@types/BounsbotReq';
import { RecurrentMessageDto } from './dto/recurrent-message.dto';
import { RecurrentMessage } from './schemas/recurrentMessage.schema';
import { Ticketing } from './schemas/ticketing.schema';

const MAX_RECURRENTS = 50;
const guildOf = (request: BounsbotRequest) => `${request.headers.guildid}`;

/** Ce que le bot range en base pour un serveur, hors configuration */
@Controller('guilds')
@ApiTags('guilds')
export class ContentController {
  constructor(
    @InjectModel(Ticketing.name) private readonly tickets: Model<Ticketing>,
    @InjectModel(RecurrentMessage.name) private readonly recurrents: Model<RecurrentMessage>,
  ) { }

  @Get('/tickets')
  openTickets(@Req() request: BounsbotRequest) {
    return this.tickets
      .find({ guildId: guildOf(request), status: { $in: ['OPEN', 'CLAIM'] } }, { _id: 0, channelId: 1, ticketId: 1, userId: 1, claimUserId: 1, reasonTicket: 1 })
      .sort({ _id: -1 }).limit(100).lean().exec();
  }

  @Get('/recurrents')
  list(@Req() request: BounsbotRequest) {
    return this.recurrents.find({ guildId: guildOf(request) }).sort({ hour: 1, minute: 1 }).lean().exec();
  }

  @Post('/recurrents')
  async create(@Req() request: BounsbotRequest, @Body() message: RecurrentMessageDto) {
    const guildId = guildOf(request);
    if (await this.recurrents.countDocuments({ guildId }) >= MAX_RECURRENTS) throw new BadRequestException(`${MAX_RECURRENTS} max`);

    if (message.date && new Date(message.date) <= new Date()) throw new BadRequestException('date');

    return this.recurrents.create({ ...message, ...(message.date && { days: [] }), guildId });
  }

  @Patch('/recurrents/:id')
  async toggle(@Req() request: BounsbotRequest, @Param('id') id: string, @Body() body: { isActive?: boolean }) {
    if (!isValidObjectId(id)) throw new NotFoundException();

    // réactiver remet aussi le nombre d'erreurs à zéro
    const message = await this.recurrents.findOneAndUpdate({ _id: id, guildId: guildOf(request) }, { $set: { isActive: body?.isActive === true, retryCount: 0 } }, { new: true }).lean().exec();
    if (!message) throw new NotFoundException();
    return message;
  }

  @Delete('/recurrents/:id')
  async remove(@Req() request: BounsbotRequest, @Param('id') id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException();

    const { deletedCount } = await this.recurrents.deleteOne({ _id: id, guildId: guildOf(request) }).exec();
    if (!deletedCount) throw new NotFoundException();
    return { success: true };
  }
}
