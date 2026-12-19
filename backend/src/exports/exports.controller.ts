import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators.js';
import { ExportSalesQuery } from './dto/export-sales.query.js';
import { type ExportFile, ExportsService } from './exports.service.js';

const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Exportar a Excel (contrato S4 §3.6, en `.xlsx` por decisión de jazmin en HU-13). Solo la jefa (tabla 4.9:
 * "Gestionar usuarias y exportar datos"); la empleada recibe 403.
 */
@Controller('exports')
@Roles(UserRole.OWNER)
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('products.xlsx')
  async products() {
    return download(await this.exports.products());
  }

  @Get('sales.xlsx')
  async sales(@Query() query: ExportSalesQuery) {
    return download(await this.exports.sales(query));
  }
}

function download(file: ExportFile): StreamableFile {
  return new StreamableFile(file.content, {
    type: XLSX_TYPE,
    disposition: `attachment; filename="${file.filename}"`,
    length: file.content.length,
  });
}
