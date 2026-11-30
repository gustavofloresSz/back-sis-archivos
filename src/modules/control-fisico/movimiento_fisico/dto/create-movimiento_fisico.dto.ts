import { Type } from 'class-transformer';
import { IsEmpty, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { TipoMovimientoFisico } from '../entities/movimiento_fisico.entity';

export class CreateMovimientoFisicoDto {

  @IsOptional()
  @IsEmpty({ message: 'La devolución se realiza en la ubicación original; no se admite otro destino.' })
  ubicacion_destino?: never;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  tramite_id: number;

  @IsIn([TipoMovimientoFisico.DESARCHIVO, TipoMovimientoFisico.PRESTAMO_REVISION, TipoMovimientoFisico.DEVOLUCION])
  tipo_movimiento: TipoMovimientoFisico;

  @IsOptional()
  @IsEmpty({ message: 'La devolución se realiza en la ubicación original; no se admite otro destino.' })
  ubicacion_destino_id?: never;

  @IsOptional()
  @IsString()
  nombre_persona?: string;

  @IsOptional()
  @IsString()
  documento_persona?: string;

  @IsOptional()
  @IsString()
  motivo?: string;
}
