import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../common/decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * GET /api/health: lo usa Render para saber si el servicio está vivo y la tarea
 * programada que lo despierta en horario de atención (Render se duerme a los 15 min).
 */
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
