import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
  ValidateBy,
  ValidateNested,
  type ValidationArguments,
} from 'class-validator';
import { PriceList } from '@prisma/client';
import { MAX_AMOUNT, MONEY } from '../../products/dto/create-product.dto.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';
import { INSTALLMENTS, SaleItemInputDto } from './create-sale.dto.js';

/** Opcional. Con CARD: 1, 3 o 6. Con CASH no van (son del crédito). */
function OptionalInstallments() {
  const isCard = (args: ValidationArguments) =>
    (args.object as PreviewSaleDto).priceList === PriceList.CARD;
  return ValidateBy({
    name: 'optionalInstallments',
    validator: {
      validate: (value: unknown, args) =>
        value === undefined ||
        (isCard(args!) && INSTALLMENTS.includes(value as number)),
      defaultMessage: (args) =>
        isCard(args!)
          ? 'Elegí 1, 3 o 6 cuotas'
          : 'Las cuotas son solo para el pago con crédito',
    },
  });
}

/** El campo solo va con la lista CARD (es del crédito). */
function OnlyWithCard() {
  return ValidateBy({
    name: 'onlyWithCard',
    validator: {
      validate: (_value: unknown, args) =>
        (args!.object as PreviewSaleDto).priceList === PriceList.CARD,
      defaultMessage: () =>
        'El monto con crédito es solo para el pago con crédito',
    },
  });
}

/** POST /sales/preview (contrato S3 §3.1). `PROMO` no se usa (§8 #4). */
export class PreviewSaleDto {
  @IsArray({ message: 'Agregá al menos una prenda' })
  @ArrayMinSize(1, { message: 'Agregá al menos una prenda' })
  @ArrayMaxSize(50, { message: 'La venta puede tener hasta 50 líneas' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @IsIn([PriceList.CASH, PriceList.CARD], {
    message: 'La lista de precios tiene que ser efectivo o tarjeta',
  })
  priceList: PriceList;

  /** Si vienen, el preview devuelve el valor de cada cuota (§8 #14). */
  @OptionalInstallments()
  installments?: number;

  /** Pago mixto: lo que va con crédito. La cuota se calcula sobre esto (§3.1, §8 #14). Solo con CARD. */
  @IsOptional()
  @OnlyWithCard()
  @IsNumber(MONEY, {
    message: 'El monto tiene que ser un número con hasta 2 decimales',
  })
  @IsPositive({ message: 'El monto tiene que ser mayor que 0' })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  creditAmount?: number;

  /** Saldo a favor con el que se paga (contrato S5 §7). `priceList` es la de cómo se paga lo que falte. */
  @IsOptional()
  @IsInt({ message: 'Elegí un saldo a favor válido' })
  @Min(1, { message: 'Elegí un saldo a favor válido' })
  @Max(MAX_INT, { message: 'Elegí un saldo a favor válido' })
  storeCreditId?: number;
}
