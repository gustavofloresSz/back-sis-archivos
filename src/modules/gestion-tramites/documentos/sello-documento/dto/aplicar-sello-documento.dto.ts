import { Transform, Type } from 'class-transformer';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsEnum, IsInt, IsOptional, IsIn, IsString, MaxLength, Min } from 'class-validator';
import { TIPOS_REFERENCIA_PH } from '../../../catalogos/clasificacion-tramite/propiedad-horizontal';
import { TipoSello } from '../../archivo/enums/tipo-sello.enum';

export class AplicarSelloDocumentoDto {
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

  @IsArray({ message: 'Selecciona los tipos de sello.' })
  @ArrayNotEmpty({ message: 'Selecciona al menos un sello.' })
  @ArrayUnique({ message: 'Cada tipo de sello se puede seleccionar una sola vez.' })
  @IsEnum(TipoSello, { each: true, message: 'El tipo de sello seleccionado no es válido.' })
  tipos_sello: TipoSello[];
}
