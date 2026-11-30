import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class CrearRestriccionDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @IsNotEmpty() @MaxLength(5000)
  restriccion: string;
}

export class LevantarRestriccionDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @IsNotEmpty() @MaxLength(5000)
  motivo_levantamiento: string;
}

export class LevantamientoPendienteDto extends LevantarRestriccionDto {
  @IsInt() @Min(1) id: number;
}
