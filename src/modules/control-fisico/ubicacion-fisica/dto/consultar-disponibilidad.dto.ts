import { PickType } from '@nestjs/mapped-types';
import { CreateUbicacionFisicaDto } from './create-ubicacion-fisica.dto';

export class ConsultarDisponibilidadDto extends PickType(
  CreateUbicacionFisicaDto,
  ['estante_fisico_id', 'fila', 'columna'] as const,
) {}
