import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  ValidateNested,
} from 'class-validator';
import { PriceList } from '@prisma/client';
import { SaleItemInputDto } from './create-sale.dto.js';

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
}
