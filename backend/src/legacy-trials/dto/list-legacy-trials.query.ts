import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { LegacyTrialStatus } from '@prisma/client';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

const PAGE_MESSAGE = 'La página tiene que ser un entero desde 1';
const PAGE_SIZE_MESSAGE =
  'El tamaño de página tiene que ser un entero de 1 a 100';

/** Quién se la llevó: una clienta de Córdoba o una empleada (la hoja anota las dos juntas). */
export const LEGACY_TRIAL_ORIGINS = ['CORDOBA', 'STORE'] as const;
export type LegacyTrialOrigin = (typeof LEGACY_TRIAL_ORIGINS)[number];

/** GET /legacy-trials (HU-31). */
export class ListLegacyTrialsQuery {
  /** Contiene el texto en la clienta, la prenda, el código o la nota, sin importar mayúsculas. */
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  q?: string;

  @IsOptional()
  @IsIn(Object.values(LegacyTrialStatus), {
    message: 'Elegí un estado válido',
  })
  status?: LegacyTrialStatus;

  @IsOptional()
  @IsIn(LEGACY_TRIAL_ORIGINS, { message: 'Elegí Córdoba o empleadas' })
  origin?: LegacyTrialOrigin;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: PAGE_MESSAGE })
  @Min(1, { message: PAGE_MESSAGE })
  @Max(MAX_INT, { message: PAGE_MESSAGE })
  page: number = 1;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: PAGE_SIZE_MESSAGE })
  @Min(1, { message: PAGE_SIZE_MESSAGE })
  @Max(100, { message: PAGE_SIZE_MESSAGE })
  pageSize: number = 50;
}
