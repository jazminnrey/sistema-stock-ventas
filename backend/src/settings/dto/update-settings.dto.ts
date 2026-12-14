import { IsInt, IsNumber, Max, Min, ValidateIf } from 'class-validator';

/** Contrato S2 §3.6.2. Los dos son opcionales y no aceptan `null`; un cuerpo vacío no cambia nada. */
export class UpdateSettingsDto {
  /** De 0 a 200, con hasta 2 decimales (como el % de la prenda). */
  @ValidateIf((_o, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(200)
  defaultCardSurchargePct?: number;

  /** Entero de 0 a 100 (RF-12, decisión #15). */
  @ValidateIf((_o, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  lowStockThreshold?: number;
}
