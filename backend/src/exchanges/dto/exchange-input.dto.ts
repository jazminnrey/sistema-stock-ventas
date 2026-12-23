import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsInt,
  IsOptional,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PriceList } from '@prisma/client';
import { MAX_AMOUNT, MONEY } from '../../products/dto/create-product.dto.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';
import {
  SaleItemInputDto,
  SalePaymentInputDto,
} from '../../sales/dto/create-sale.dto.js';

const RETURNS_MESSAGE = 'Elegí qué devuelve';
const LINES_MESSAGE = 'El cambio puede tener hasta 50 líneas';
const QUANTITY_MESSAGE = 'La cantidad tiene que ser un entero de 1 a 999';
const SALE_MESSAGE = 'Elegí una venta válida';
const RECOGNIZED_MESSAGE = 'Escribí cuánto se pagó por la prenda';
const AMOUNT_MESSAGE = 'El monto tiene que ser un número con hasta 2 decimales';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : (value ?? '');

/** Con venta: `saleItemId`. Sin venta: `variantId` y lo que se le reconoce por cada una. */
export class ExchangeReturnInputDto {
  @ValidateIf((o: ExchangeReturnInputDto) => o.saleItemId !== undefined)
  @IsInt({ message: RETURNS_MESSAGE })
  @Min(1, { message: RETURNS_MESSAGE })
  @Max(MAX_INT, { message: RETURNS_MESSAGE })
  saleItemId?: number;

  @ValidateIf((o: ExchangeReturnInputDto) => o.variantId !== undefined)
  @IsInt({ message: RETURNS_MESSAGE })
  @Min(1, { message: RETURNS_MESSAGE })
  @Max(MAX_INT, { message: RETURNS_MESSAGE })
  variantId?: number;

  @IsInt({ message: QUANTITY_MESSAGE })
  @Min(1, { message: QUANTITY_MESSAGE })
  @Max(999, { message: QUANTITY_MESSAGE })
  quantity: number;

  @ValidateIf((o: ExchangeReturnInputDto) => o.variantId !== undefined)
  @IsNumber(MONEY, { message: RECOGNIZED_MESSAGE })
  @IsPositive({ message: RECOGNIZED_MESSAGE })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  recognizedUnitPrice?: number;
}

/** Con venta, todas las líneas son de la venta; sin venta, ninguna. */
function MatchesSale() {
  return ValidateBy(
    {
      name: 'matchesSale',
      validator: {
        validate: (value: unknown, args) => {
          if (!Array.isArray(value)) return true; // ya avisa @IsArray
          const linked = (args!.object as ExchangeInputDto).saleId !== null;
          return (value as (ExchangeReturnInputDto | null)[]).every((r) =>
            linked
              ? r?.saleItemId !== undefined &&
                r.variantId === undefined &&
                r.recognizedUnitPrice === undefined
              : r?.variantId !== undefined && r.saleItemId === undefined,
          );
        },
      },
    },
    { message: RETURNS_MESSAGE },
  );
}

/** `CASH` o `CARD` si se lleva algo; sin entregas, `null`. */
function MatchesDeliveries() {
  return ValidateBy(
    {
      name: 'matchesDeliveries',
      validator: {
        validate: (value: unknown, args) => {
          const { deliveries } = args!.object as ExchangeInputDto;
          if (!Array.isArray(deliveries)) return true;
          return deliveries.length === 0
            ? value === null
            : value === PriceList.CASH || value === PriceList.CARD;
        },
      },
    },
    { message: 'Elegí la lista de precios' },
  );
}

/** POST /exchanges/preview (contrato S5 §3.3). */
export class ExchangeInputDto {
  /** null = no se pudo identificar la venta (CA-26.1). */
  @ValidateIf((o: ExchangeInputDto) => o.saleId !== null)
  @IsInt({ message: SALE_MESSAGE })
  @Min(1, { message: SALE_MESSAGE })
  @Max(MAX_INT, { message: SALE_MESSAGE })
  saleId: number | null;

  @IsArray({ message: RETURNS_MESSAGE })
  @ArrayMinSize(1, { message: RETURNS_MESSAGE })
  @ArrayMaxSize(50, { message: LINES_MESSAGE })
  @MatchesSale()
  @ValidateNested({ each: true })
  @Type(() => ExchangeReturnInputDto)
  returns: ExchangeReturnInputDto[];

  /** Vacío = devolución sin reemplazo. */
  @IsArray({ message: 'Elegí qué se lleva' })
  @ArrayMaxSize(50, { message: LINES_MESSAGE })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  deliveries: SaleItemInputDto[];

  @MatchesDeliveries()
  priceList: PriceList | null;
}

/** A nombre de quién queda el saldo (contrato S5 §3.4). */
export class CreditHolderDto {
  @Transform(trimmed)
  @IsString({ message: 'Escribí el nombre de la clienta' })
  @IsNotEmpty({ message: 'Escribí el nombre de la clienta' })
  @MaxLength(80, { message: 'El nombre puede tener hasta 80 caracteres' })
  name: string = '';

  @Transform(trimmed)
  @Matches(/^[\d +()-]{6,20}$/, { message: 'Escribí un teléfono válido' })
  phone: string = '';
}

/** POST /exchanges (contrato S5 §3.4). */
export class CreateExchangeDto extends ExchangeInputDto {
  @IsOptional() @IsInt({ message: 'Revisá el turno' }) cashSessionId?: number;
  @IsUUID(undefined, { message: 'Falta el identificador del pedido' })
  requestId: string;

  @Transform(trimmed)
  @IsString({ message: 'Escribí el motivo' })
  @IsNotEmpty({ message: 'Escribí el motivo' })
  @MaxLength(200, { message: 'El motivo puede tener hasta 200 caracteres' })
  reason: string = '';

  /** Los importes que mostró la cotización: si cambiaron, no se guarda. */
  @IsNumber(MONEY, { message: AMOUNT_MESSAGE })
  @Min(0, { message: AMOUNT_MESSAGE })
  amountDue: number;

  @IsNumber(MONEY, { message: AMOUNT_MESSAGE })
  @Min(0, { message: AMOUNT_MESSAGE })
  creditToIssue: number;

  /** Vacío si no hay diferencia para cobrar. */
  @IsArray({ message: 'Elegí el medio de pago' })
  @ArrayMaxSize(4, { message: 'La venta puede tener hasta 4 medios de pago' })
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];

  /** Solo se mira si queda saldo: si no, se ignora y no se guarda (RNF-13). */
  @ValidateIf((o: CreateExchangeDto) => o.creditToIssue > 0)
  @IsDefined({ message: 'Escribí el nombre de la clienta' })
  @ValidateNested({ message: 'Escribí el nombre de la clienta' })
  @Type(() => CreditHolderDto)
  holder?: CreditHolderDto;
}
