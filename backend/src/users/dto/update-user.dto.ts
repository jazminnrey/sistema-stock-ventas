import { UserRole } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  /** Al cambiarla se cierran todas las sesiones de la usuaria (RF-02). */
  @IsOptional()
  @IsString()
  @MinLength(8, {
    message: 'La contraseña tiene que tener al menos 8 caracteres',
  })
  @MaxLength(72, {
    message: 'La contraseña puede tener hasta 72 caracteres',
  })
  password?: string;
}
