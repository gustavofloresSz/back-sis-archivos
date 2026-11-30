import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/pagination/pagination-query.dto';
import { CRITERIOS_REPORTE, CriterioReporte } from '../filtros-busqueda';

export class BuscarReportesDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(CRITERIOS_REPORTE)
  criterio: CriterioReporte = 'todos';

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  fecha_resolucion?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  institucion_id?: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  fecha_desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  fecha_hasta?: string;
}
