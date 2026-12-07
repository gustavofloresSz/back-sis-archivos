import { aplicarFiltrosReporte, tieneFiltrosReporte } from './filtros-busqueda';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tramite } from '../tramite/entities/tramite.entity';
import { TramitesService } from '../tramite/tramites.service';
import { BuscarReportesDto } from './dto/buscar-reportes.dto';
import { ArchivoService } from '../documentos/archivo/archivo.service';


import { Institucion } from '../../organizacion/institucion/entities/institucion.entity';
import { MovimientoFisico } from '../../control-fisico/movimiento_fisico/entities/movimiento_fisico.entity';

@Injectable()
export class ReportesService {
  constructor(
    private readonly tramitesService: TramitesService,
    @InjectRepository(Tramite) private readonly tramiteRepository: Repository<Tramite>,
    private readonly archivoService: ArchivoService,
  ) {}

  obtenerInstituciones() {
    return this.tramiteRepository.manager.getRepository(Institucion).find({
      select: { id: true, nombre: true, sigla: true },
      order: { nombre: 'ASC', id: 'ASC' },
    });
  }

  async buscarTramites(filtros: BuscarReportesDto) {
    const page = filtros.page ?? 1;
    const limit = filtros.limit ?? 10;
    if (!tieneFiltrosReporte(filtros)) return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
    const query = this.tramiteRepository.createQueryBuilder('tramite')
      .leftJoinAndSelect('tramite.tipo_tramite', 'tipo_tramite')
      .leftJoinAndSelect('tramite.estado_actual', 'estado_actual')
      .leftJoinAndSelect('tramite.usuario_registro', 'usuario_registro')
      .leftJoinAndSelect('usuario_registro.institucion', 'institucion_busqueda');
    aplicarFiltrosReporte(query, filtros);
    const [data, total] = await query
      .orderBy('tipo_tramite.segmento', 'ASC')
      .addOrderBy('institucion_busqueda.sigla', 'ASC')
      .addOrderBy('tramite.gestion', 'ASC')
      .addOrderBy('tramite.num_tramite', 'ASC')
      .addOrderBy('tramite.id', 'ASC')
      .skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async obtenerTramite(id: number) {
    const tramite = await this.tramitesService.findOneParaReporte(id);
    const historialFisico = await this.tramiteRepository.manager.getRepository(MovimientoFisico).find({
      where: { tramite_id: id },
      relations: {
        usuario_registro: true,
        ubicacion_origen: { estante_fisico: { ambiente_fisico: { institucion: true } } },
        ubicacion_destino: { estante_fisico: { ambiente_fisico: { institucion: true } } },
      },
      order: { fecha_movimiento: 'DESC', id: 'DESC' },
    });
    return { ...tramite, historial_fisico: historialFisico };
  }

  async obtenerArchivo(tramiteId: number, archivoId: number) {
    const tramite = await this.tramitesService.findOneParaReporte(tramiteId);
    const archivo = tramite.archivos.find((item) => item.id === archivoId);
    if (!archivo) throw new NotFoundException('Archivo no encontrado en este trámite');
    return this.archivoService.prepararEntrega(archivo);
  }

  async contarPaginasArchivo(tramiteId: number, archivoId: number) {
    const tramite = await this.tramitesService.findOneParaReporte(tramiteId);
    const archivo = tramite.archivos.find(item => item.id === archivoId);
    if (!archivo) throw new NotFoundException('Archivo no encontrado en este trámite');
    return this.archivoService.contarPaginas(archivo);
  }

}
