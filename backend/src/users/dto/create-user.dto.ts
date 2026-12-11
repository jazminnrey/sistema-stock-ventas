import { UserRole } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  /** Minúsculas, números, punto o guion bajo. Ej.: zoe, angy */
  @Matches(/^[a-z0-9._]{3,30}$/, {
    message:
      'El usuario va en minúsculas, de 3 a 30 letras, números, punto o guion bajo',
  })
  username: string;

  @IsString()
  @MinLength(8, {
    message: 'La contraseña tiene que tener al menos 8 caracteres',
  })
  @MaxLength(72, {
    message: 'La contraseña puede tener hasta 72 caracteres',
  })
  password: string;

  @IsEnum(UserRole)
  role: UserRole;
}
