import { Expose } from 'class-transformer';
import { ArrayNotEmpty, ArrayUnique, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { DAYS } from '../schemas/recurrentMessage.schema';

export class RecurrentMessageDto {
    @Expose() @Matches(/^\d{17,20}$/)
    channelId: string;

    @Expose() @IsString() @Length(1, 2000)
    content: string;

    @Expose() @ArrayNotEmpty() @ArrayUnique() @IsIn(DAYS, { each: true })
    days: string[];

    @Expose() @IsInt() @Min(0) @Max(23)
    hour: number;

    @Expose() @IsInt() @Min(0) @Max(59)
    minute: number;

    @Expose() @IsOptional() @IsBoolean()
    ignoreDuplicates: boolean;
}
