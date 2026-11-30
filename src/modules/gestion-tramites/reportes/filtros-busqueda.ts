import { BadRequestException } from '@nestjs/common';
import { SelectQueryBuilder } from 'typeorm';
import { Tramite } from '../tramite/entities/tramite.entity';
import { Archivo } from '../documentos/archivo/entities/archivo.entity';
import { ArchivoEstado } from '../documentos/archivo/enums/archivo-estado.enum';

export const CRITERIOS_REPORTE = ['todos', 'solicitante', 'institucion', 'codigo_catastral', 'matricula', 'num_tramite', 'num_folder', 'resolucion_municipal', 'fecha_resolucion'] as const;
export type CriterioReporte = typeof CRITERIOS_REPORTE[number];
interface FiltrosBusqueda {
  search?: string; criterio?: CriterioReporte; institucion_id?: number;
  fecha_desde?: string; fecha_hasta?: string; fecha_resolucion?: string;
}
export function tieneFiltrosReporte(f: FiltrosBusqueda): boolean {
  return !!(f.search?.trim() || f.institucion_id || f.fecha_desde || f.fecha_hasta || f.fecha_resolucion);
}
export function aplicarFiltrosReporte(query: SelectQueryBuilder<Tramite>, filtros: FiltrosBusqueda): void {
  if (filtros.fecha_desde && filtros.fecha_hasta && filtros.fecha_desde > filtros.fecha_hasta) {
    throw new BadRequestException('La fecha desde no puede ser posterior a la fecha hasta');
  }
  const texto = filtros.search?.trim().toLowerCase() ?? '';
  const search = `%${texto.replace(/[\\%_]/g, '\\$&')}%`;
  const campos: Partial<Record<CriterioReporte, string>> = {
    solicitante: 'tramite.nombres_apellidos', codigo_catastral: 'tramite.codigo_catastral', matricula: 'tramite.matricula',
    resolucion_municipal: 'tramite.resolucion_municipal',
  };
  if (texto) {
    const campo = campos[filtros.criterio ?? 'todos'];
    if (campo) query.andWhere(`LOWER(${campo}) LIKE :search`, { search });
    else if (filtros.criterio === 'num_folder' || filtros.criterio === 'num_tramite') {
      const nombre = filtros.criterio === 'num_folder' ? 'folder' : 'trámite';
      if (!/^\d+$/.test(texto)) throw new BadRequestException(`El número de ${nombre} debe contener solo dígitos.`);
      const campo = filtros.criterio === 'num_folder' ? 'tramite.num_folder' : 'tramite.num_tramite';
      query.andWhere(`${campo}::numeric = CAST(:numero AS numeric)`, { numero: texto });
    } else if (filtros.criterio === 'institucion') {
      query.andWhere('(LOWER(institucion_busqueda.nombre) LIKE :search OR LOWER(institucion_busqueda.sigla) LIKE :search)', { search });
    } else if (filtros.criterio === 'fecha_resolucion') {
      throw new BadRequestException('Seleccione la fecha de resolución en el calendario.');
    } else if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(texto)) {
      const archivos = query.subQuery().select('1').from(Archivo, 'archivo')
        .where('archivo.tramite_id = tramite.id').andWhere('archivo.estado = :estadoArchivo').andWhere('archivo.codigo = :codigoArchivo');
      query.andWhere(`EXISTS ${archivos.getQuery()}`, { estadoArchivo: ArchivoEstado.ACTIVO, codigoArchivo: texto });
    } else {
      query.andWhere(`(LOWER(tramite.codigo_tramite) LIKE :search OR LOWER(tramite.nombres_apellidos) LIKE :search
        OR LOWER(tramite.codigo_catastral) LIKE :search OR LOWER(tramite.matricula) LIKE :search
        OR LOWER(tramite.descripcion) LIKE :search OR LOWER(tipo_tramite.nombre) LIKE :search
        OR LOWER(tramite.resolucion_municipal) LIKE :search OR LOWER(tramite.zona) LIKE :search
        OR CAST(tramite.gestion AS text) LIKE :search OR CAST(tramite.num_folder AS text) LIKE :search
        OR CAST(tramite.num_tramite AS text) LIKE :search OR TO_CHAR(tramite.fecha_resolucion, 'DD/MM/YYYY') LIKE :search
        OR LOWER(institucion_busqueda.nombre) LIKE :search OR LOWER(institucion_busqueda.sigla) LIKE :search)`, { search });
    }
  }
  if (filtros.institucion_id) query.andWhere('institucion_busqueda.id = :institucionBusquedaId', { institucionBusquedaId: filtros.institucion_id });
  if (filtros.fecha_desde) query.andWhere('tramite.fecha_registro >= CAST(:fechaDesde AS date)', { fechaDesde: filtros.fecha_desde });
  if (filtros.fecha_hasta) query.andWhere("tramite.fecha_registro < CAST(:fechaHasta AS date) + INTERVAL '1 day'", { fechaHasta: filtros.fecha_hasta });
  if (filtros.fecha_resolucion) query.andWhere('CAST(tramite.fecha_resolucion AS date) = CAST(:fechaResolucion AS date)', { fechaResolucion: filtros.fecha_resolucion });
}
