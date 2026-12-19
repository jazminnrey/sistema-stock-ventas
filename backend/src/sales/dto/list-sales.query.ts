import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min, ValidateBy } from 'class-validator';
import { PaymentMethod, SaleChannel, SaleStatus } from '@prisma/client';
import { IsDay, ValidRange } from '../../common/date-range.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';
import { PAYMENT_METHODS } from './create-sale.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

/** `date` es un día; `from`/`to`, un rango: no se mandan juntos (contrato S4 §3.3). */
function NotWithRange() {
  return ValidateBy({
    name: 'notWithRange',
    validator: {
      validate: (_: unknown, args) => {
        const q = args!.object as ListSalesQuery;
        return q.from === undefined && q.to === undefined;
      },
      defaultMessage: () => 'Elegí un día o un rango, no los dos',
    },
  });
}

/** GET /sales (contrato S3 §3.3, ampliado en S4 §3.3 con HU-13). */
export class ListSalesQuery {
  /** Día en hora de Argentina. Sin `date` ni `from`/`to`: hoy. */
  @IsOptional()
  @IsDay()
  @NotWithRange()
  date?: string;

  /** Rango en hora de Argentina, inclusive. Si viene uno solo, el otro es el mismo día. */
  @IsOptional()
  @IsDay()
  from?: string;

  @IsOptional()
  @IsDay()
  @ValidRange()
  to?: string;

  /** Solo las de esa vendedora. Una que no existe trae la página vacía (decisión de jazmin, HU-13). */
  @IsOptional()
  @Transform(toInt)
  @ValidateBy(
    {
      name: 'isUserId',
      // Una sola regla: con tres (entero, mínimo, máximo) el mensaje saldría repetido.
      validator: {
        validate: (v: unknown) =>
          typeof v === 'number' &&
          Number.isInteger(v) &&
          v >= 1 &&
          v <= MAX_INT,
      },
    },
    { message: 'Elegí una vendedora válida' },
  )
  sellerId?: number;

  /** Solo las que tienen al menos un pago con ese medio (un pago mixto entra por cualquiera). */
  @IsOptional()
  @IsIn(PAYMENT_METHODS, {
    message:
      'El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR',
  })
  method?: PaymentMethod;

  @IsOptional()
  @IsIn([SaleChannel.STORE, SaleChannel.CORDOBA], {
    message: 'El lugar de venta tiene que ser el local o Córdoba',
  })
  channel?: SaleChannel;

  @IsOptional()
  @IsIn([SaleStatus.COMPLETED, SaleStatus.VOIDED], {
    message: 'El estado tiene que ser completada o anulada',
  })
  status?: SaleStatus;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'La página tiene que ser un entero desde 1' })
  @Min(1, { message: 'La página tiene que ser un entero desde 1' })
  @Max(MAX_INT, { message: 'La página tiene que ser un entero desde 1' })
  page: number = 1;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'El tamaño de página tiene que ser un entero de 1 a 100' })
  @Min(1, { message: 'El tamaño de página tiene que ser un entero de 1 a 100' })
  @Max(100, {
    message: 'El tamaño de página tiene que ser un entero de 1 a 100',
  })
  pageSize: number = 30;
}
