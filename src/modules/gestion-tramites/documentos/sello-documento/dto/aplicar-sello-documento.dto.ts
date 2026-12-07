import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsIn, IsString, Matches, MaxLength, Min } from 'class-validator';
import { TIPOS_REFERENCIA_PH } from '../../../catalogos/clasificacion-tramite/propiedad-horizontal';

export class AplicarSelloDocumentoDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value)
  @IsString({ message: 'FS para legalización debe ser un texto.' })
  @Matches(/\S/, { message: 'Ingrese el texto de FS para legalización.' })
  @MaxLength(200)
  fs_legalizacion?: string;

  @IsOptional() @IsIn(TIPOS_REFERENCIA_PH)
  ph_tipo_referencia?: string;

  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MaxLength(200)
  ph_referencia?: string;

  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MaxLength(200)
  ph_referencia_unidad?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  archivo_id: number;

}
