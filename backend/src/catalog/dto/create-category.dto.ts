import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Contrato S2 §3.2.2. */
export class CreateCategoryDto {
  /** De 1 a 40, sin espacios en los bordes. Único sin importar mayúsculas (§8 #2). */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name: string;
}
