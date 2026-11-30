import { PickType } from '@nestjs/mapped-types';
import { CreateUbicacionFisicaDto } from '../../../control-fisico/ubicacion-fisica/dto/create-ubicacion-fisica.dto';

export class AsignarUbicacionTramiteDto extends PickType(CreateUbicacionFisicaDto, [
  'estante_fisico_id',
  'fila',
  'columna',
] as const) {}
