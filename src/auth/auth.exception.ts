import { HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';

export class AuthUnauthorizedException extends HttpException {
    constructor() {
        super(
            {
                message: 'Unauthorized',
                status: HttpStatus.UNAUTHORIZED,
                id: 'error.auth.unauthorized',
            },
            HttpStatus.UNAUTHORIZED,
        );
    }
}

export class AuthGuildPermissionException extends HttpException {
    constructor() {
        super(
            {
                message: 'Insufficient permission to access this guild.',
                status: HttpStatus.FORBIDDEN,
                id: 'error.auth.guild_permission',
            },
            HttpStatus.FORBIDDEN,
        );
    }
}

export class GuildIdMissingException extends HttpException {
    constructor() {
        super(
            {
                message: 'Guild id missing.',
                status: HttpStatus.BAD_REQUEST,
                id: 'error.auth.guild_id_missing',
            },
            HttpStatus.BAD_REQUEST,
        );
    }
}

/** 401 : session à refaire. Le reste (limite, panne) est passager : ne pas déconnecter la personne */
export const discordError = (status: number) => status == 401 ? new invalidTokenException() : new ServiceUnavailableException(`Discord : ${status}`);

export class invalidTokenException extends HttpException {
    constructor() {
        super(
            {
                message: 'Invalid token.',
                status: HttpStatus.UNAUTHORIZED,
                id: 'error.auth.invalid_token',
            },
            HttpStatus.UNAUTHORIZED,
        );
    }
}