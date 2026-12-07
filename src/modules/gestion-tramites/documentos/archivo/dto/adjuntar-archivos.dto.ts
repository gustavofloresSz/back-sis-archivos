import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsOptional } from 'class-validator';
import { TipoDocumento } from '../enums/tipo-documento.enum';
import { CANTIDAD_MAXIMA_ARCHIVOS_TRAMITE } from '../config/archivo-upload.config';

export class AdjuntarArchivosDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
  })
  @IsArray()
  @ArrayMaxSize(CANTIDAD_MAXIMA_ARCHIVOS_TRAMITE)
  @IsEnum(TipoDocumento, { each: true, message: 'El tipo de documento debe ser Plano, Resolución u Otro.' })
  tipos_documento?: TipoDocumento[];
}
