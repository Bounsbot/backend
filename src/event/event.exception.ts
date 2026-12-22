import { HttpException, HttpStatus } from '@nestjs/common';

export class BotUnavailableException extends HttpException {
    constructor() {
        super(
            {
                message: 'Bouns\'Bot ne répond pas pour le moment.',
                status: HttpStatus.SERVICE_UNAVAILABLE,
                id: 'error.bot.unavailable',
            },
            HttpStatus.SERVICE_UNAVAILABLE,
        );
    }
}
