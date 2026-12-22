import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';
import { EventModule } from '../event/event.module';

@Module({
  imports: [TerminusModule, EventModule],
  controllers: [HealthController],
})
export class HealthModule {

}
