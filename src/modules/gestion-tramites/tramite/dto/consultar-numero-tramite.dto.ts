import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class ConsultarNumeroTramiteDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  num_tramite: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  gestion: number;
}
