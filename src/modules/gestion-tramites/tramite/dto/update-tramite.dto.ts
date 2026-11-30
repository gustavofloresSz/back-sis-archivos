import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateTramiteDto } from './create-tramite.dto';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, ValidateNested } from 'class-validator';
import { LevantamientoPendienteDto } from '../../restricciones/dto/restriccion.dto';

export class UpdateTramiteDto extends PartialType(
  OmitType(CreateTramiteDto, [
    'gestion',
    'num_tramite',
    'estado_actual_id',
    'numero_comprobante',
    'monto_comprobante',
    'concepto_comprobante',
    'estado_inicial_id',
    'motivo_estado_inicial',
  ] as const),
) {
  @IsOptional() @IsArray() @ArrayMaxSize(50)
  @ValidateNested({ each: true }) @Type(() => LevantamientoPendienteDto)
  levantamientos?: LevantamientoPendienteDto[];
}
