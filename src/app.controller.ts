import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  status() {
    return { name: "Bouns'Bot API", status: 'ok' };
  }
}
