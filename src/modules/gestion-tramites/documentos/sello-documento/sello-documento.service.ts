import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  concatTransformationMatrix,
  PDFDocument,
  PDFPage,
  popGraphicsState,
  pushGraphicsState,
  StandardFonts,
} from 'pdf-lib';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { In, Repository } from 'typeorm';
import { ArchivoEstado } from '../archivo/enums/archivo-estado.enum';
import { Archivo } from '../archivo/entities/archivo.entity';
import { Tramite } from '../../tramite/entities/tramite.entity';
import { Usuario } from '../../../usuarios/entities/usuario.entity';
import { validarOperacionPermitida } from '../../../usuarios/policies/acceso-institucional.policy';
import { AplicarSelloDocumentoDto } from './dto/aplicar-sello-documento.dto';
import { DatosSelloDocumento } from './interfaces/datos-sello-documento.interface';
import { esUrbanizacion } from '../../catalogos/clasificacion-tramite/es-urbanizacion';
import { datosPropiedadHorizontal, esPropiedadHorizontal, TIPOS_REFERENCIA_PH } from '../../catalogos/clasificacion-tramite/propiedad-horizontal';
import {
  ALTO_SELLO_PLANO,
  ANCHO_SELLO,
  dibujarSelloCopiaLegalizada,
  GROSOR_BORDE_EXTERIOR,
  PosicionSello,
} from './templates/sello-copia-legalizada.template';
import { ALTO_SELLO_RESOLUCION, dibujarSelloResolucion } from './templates/sello-resolucion.template';
import { ArchivoService } from '../archivo/archivo.service';
import { TipoDocumento } from '../archivo/enums/tipo-documento.enum';
import { dibujarCodigoArchivo } from '../archivo/pdf/codigo-archivo';
import { obtenerTitulosSelloInstitucional, TitulosSelloInstitucional } from './config/sello-institucional.config';

const PUNTOS_POR_CM = 72 / 2.54;
const MEDIDAS_PLANO = { ancho: 10 * PUNTOS_POR_CM, alto: 6.3 * PUNTOS_POR_CM };
const MEDIDAS_RESOLUCION = { ancho: 7.5 * PUNTOS_POR_CM, alto: 3.8 * PUNTOS_POR_CM };
const MARGEN_INICIO_SELLOS = 40;
const MARGEN_FINAL_SELLOS = 18;
const SEPARACION_SELLOS = 16;

@Injectable()
export class SelloDocumentoService {
  constructor(
    @InjectRepository(Archivo)
    private readonly archivoRepository: Repository<Archivo>,
    @InjectRepository(Tramite)
    private readonly tramiteRepository: Repository<Tramite>,
    private readonly archivoService: ArchivoService,
  ) {}

  async aplicar(dto: AplicarSelloDocumentoDto, currentUser: Usuario) {
    validarOperacionPermitida(currentUser);
    const archivoOriginal = await this.archivoRepository.findOne({
      where: {
        id: dto.archivo_id,
        tramite: {
          usuario_registro: {
            institucion_id: currentUser.institucion_id,
          },
        },
      },
    });

    if (!archivoOriginal) {
      throw new NotFoundException('Archivo no encontrado');
    }
    if (
      archivoOriginal.estado !== ArchivoEstado.ACTIVO ||
      !archivoOriginal.tramite_id
    ) {
      throw new BadRequestException(
        'El archivo debe estar activo y asociado a un trámite',
      );
    }
    if (archivoOriginal.es_sellado) {
      throw new BadRequestException('El archivo seleccionado ya está sellado');
    }
    if (extname(archivoOriginal.nombre_original).toLowerCase() !== '.pdf') {
      throw new BadRequestException('Solo se pueden sellar archivos PDF');
    }
    if (!archivoOriginal.codigo) {
      throw new BadRequestException('El PDF original no tiene un código de archivo asignado');
    }

    const tipoDocumento = archivoOriginal.tipo_documento;
    if (tipoDocumento !== TipoDocumento.PLANO && tipoDocumento !== TipoDocumento.RESOLUCION) {
      throw new BadRequestException('Solo se pueden sellar documentos identificados como Plano o Resolución.');
    }

    const tramite = await this.tramiteRepository.findOne({
      relations: {
        tipo_tramite: true,
        clasificacion_tramite: true,
        usuario_registro: { institucion: true },
      },
      where: {
        id: archivoOriginal.tramite_id,
        usuario_registro: {
          institucion_id: currentUser.institucion_id,
        },
      },
    });
    if (!tramite) {
      throw new NotFoundException('Trámite asociado no encontrado');
    }
    if ((dto.ph_tipo_referencia != null || dto.ph_referencia != null || dto.ph_referencia_unidad != null) &&
      !esPropiedadHorizontal(tramite.clasificacion_tramite?.nombre)) {
      throw new BadRequestException('Las referencias del sello solo corresponden a Propiedad horizontal.');
    }

    const rutaOriginal = this.archivoService.resolverRutaFisica(archivoOriginal);
    if (!existsSync(rutaOriginal)) {
      throw new NotFoundException('El archivo PDF no existe en el almacenamiento');
    }

    const bytesOriginales = await readFile(rutaOriginal);
    if (bytesOriginales.subarray(0, 5).toString() !== '%PDF-') {
      throw new BadRequestException('El archivo seleccionado no es un PDF válido');
    }


    const titulos = obtenerTitulosSelloInstitucional(tramite.usuario_registro?.institucion);
    const emision = new Date();
    const datosSello = tipoDocumento === TipoDocumento.PLANO || esPropiedadHorizontal(tramite.clasificacion_tramite?.nombre)
      ? this.construirDatosSello(tramite, emision, titulos.plano, dto)
      : null;
    const datosPlano = tipoDocumento === TipoDocumento.PLANO ? datosSello : null;
    const bytesSellados = await this.generarPdfSellado(
      bytesOriginales,
      datosPlano,
      archivoOriginal.codigo,
      tipoDocumento === TipoDocumento.RESOLUCION,
      emision,
      titulos,
      tipoDocumento === TipoDocumento.RESOLUCION
        ? dto.fs_legalizacion ?? await this.calcularFolios(tramite.id) : undefined,
    );
    const nombreArchivo = this.generarNombreArchivo(archivoOriginal.nombre);
    const { sellados } =
      await this.archivoService.prepararDirectoriosTramite(tramite);
    const rutaDestino = resolve(sellados, nombreArchivo);

    await writeFile(rutaDestino, bytesSellados);

    try {
      const archivoSellado = this.archivoRepository.create({
        nombre: nombreArchivo,
        nombre_original: this.generarNombreOriginal(
          archivoOriginal.nombre_original,
          tipoDocumento,
        ),
        ruta: this.archivoService.rutaParaPersistir(rutaDestino),
        tramite_id: tramite.id,
        estado: ArchivoEstado.ACTIVO,
        es_sellado: true,
        codigo: archivoOriginal.codigo,
        tipo_documento: tipoDocumento,
        ph_tipo_referencia: datosSello?.propiedadHorizontal ? dto.ph_tipo_referencia : null,
        ph_referencia: datosSello?.propiedadHorizontal?.referencia ?? null,
        ph_referencia_unidad: datosSello?.propiedadHorizontal?.referenciaUnidad ?? null,
      });
      const archivoGuardado = await this.archivoRepository.save(archivoSellado);

      return {
        message: 'Copia legalizada generada correctamente.',
        archivo: archivoGuardado,
      };
    } catch (error) {
      await unlink(rutaDestino).catch(() => undefined);
      throw new InternalServerErrorException(
        'No se pudo registrar el archivo sellado',
        { cause: error },
      );
    }
  }

  private async calcularFolios(tramiteId: number): Promise<string> {
    const originales = await this.archivoRepository.find({ where: {
      tramite_id: tramiteId, estado: ArchivoEstado.ACTIVO, es_sellado: false,
      tipo_documento: In([TipoDocumento.PLANO, TipoDocumento.RESOLUCION]),
    } });
    const conteos = await Promise.all(originales.map(archivo => this.archivoService.contarPaginas(archivo)));
    if (!conteos.length || conteos.some(conteo => conteo.paginas === null)) {
      throw new BadRequestException('No se pudo calcular FS. Ingrese el valor antes de generar la copia legalizada.');
    }
    return String(Math.floor(conteos.reduce((total, conteo) => total + conteo.paginas!, 0) / 2));
  }

  private async generarPdfSellado(
    bytesOriginales: Uint8Array,
    datosPlano: DatosSelloDocumento | null,
    codigo: string,
    incluirResolucion: boolean,
    emision: Date,
    titulos: TitulosSelloInstitucional,
    folios?: string,
  ): Promise<Uint8Array> {
    try {
      const documento = await PDFDocument.load(bytesOriginales);
      const paginas = documento.getPages();
      if (!paginas.length) {
        throw new BadRequestException('El PDF no contiene páginas');
      }
      const regular = await documento.embedFont(StandardFonts.Helvetica);
      const negrita = await documento.embedFont(StandardFonts.HelveticaBold);
      const ultimaPagina = paginas[paginas.length - 1];
      const { width, height } = ultimaPagina.getSize();
      // La hoja nueva usa las dimensiones visibles para dibujar ambos elementos
      // en la misma orientación que verá el lector.
      const girada = Math.abs(ultimaPagina.getRotation().angle % 180) === 90;
      const separacion = datosPlano && incluirResolucion ? SEPARACION_SELLOS : 0;
      const altoSellos = (datosPlano ? MEDIDAS_PLANO.alto : 0)
        + (incluirResolucion ? MEDIDAS_RESOLUCION.alto : 0) + separacion;
      const anchoSellos = datosPlano ? MEDIDAS_PLANO.ancho : MEDIDAS_RESOLUCION.ancho;
      // Si la hoja de origen es pequeña, amplía la hoja final para no reducir el sello.
      const ancho = Math.max(
        girada ? height : width,
        MARGEN_INICIO_SELLOS + anchoSellos + MARGEN_FINAL_SELLOS,
      );
      const alto = Math.max(
        girada ? width : height,
        MARGEN_INICIO_SELLOS + altoSellos + MARGEN_FINAL_SELLOS,
      );
      const paginaSello = documento.addPage([ancho, alto]);
      const fuentes = { regular, negrita };
      let y = alto - MARGEN_INICIO_SELLOS;
      if (datosPlano) {
        this.dibujarSelloAMedida(paginaSello, y, ALTO_SELLO_PLANO, MEDIDAS_PLANO, posicion =>
          dibujarSelloCopiaLegalizada(paginaSello, fuentes, datosPlano, posicion),
        );
        y -= MEDIDAS_PLANO.alto + separacion;
      }
      if (incluirResolucion) {
        const datosResolucion = {
          // Si el cliente no envía FS, se cuentan solo las páginas originales,
          // antes de añadir la hoja del sello. Un único PDF es suficiente.
          folios: folios ?? String(Math.floor(paginas.length / 2)),
          tituloInstitucional: titulos.resolucion,
          fecha: this.formatearFechaEmision(emision),
          hora: emision.toLocaleTimeString('es-BO', {
            hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/La_Paz',
          }),
        };
        this.dibujarSelloAMedida(paginaSello, y, ALTO_SELLO_RESOLUCION, MEDIDAS_RESOLUCION, posicion =>
          dibujarSelloResolucion(paginaSello, fuentes, datosResolucion, posicion),
        );
      }
      await dibujarCodigoArchivo(documento, codigo);
      documento.setModificationDate(emision);
      documento.setProducer('Sistema de Gestión de Trámites Urbanos');

      return documento.save();
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new BadRequestException(
        'No se pudo procesar el PDF seleccionado',
        { cause: error },
      );
    }
  }

  private dibujarSelloAMedida(
    pagina: PDFPage,
    y: number,
    altoPlantilla: number,
    medidas: { ancho: number; alto: number },
    dibujar: (posicion: PosicionSello) => void,
  ): void {
    // El trazo se centra en el contorno: el grosor también cuenta para la medida exterior.
    const escalaX = medidas.ancho / (ANCHO_SELLO + GROSOR_BORDE_EXTERIOR);
    const escalaY = medidas.alto / (altoPlantilla + GROSOR_BORDE_EXTERIOR);
    const medioBorde = GROSOR_BORDE_EXTERIOR / 2;
    pagina.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        escalaX, 0, 0, escalaY,
        MARGEN_INICIO_SELLOS + medioBorde * escalaX,
        y - medioBorde * escalaY,
      ),
    );
    dibujar({ x: 0, y: 0, escala: 1 });
    pagina.pushOperators(popGraphicsState());
  }

  private construirDatosSello(tramite: Tramite, emision: Date, tituloInstitucional: string, referenciaPH?: Pick<AplicarSelloDocumentoDto, 'ph_tipo_referencia' | 'ph_referencia' | 'ph_referencia_unidad'>): DatosSelloDocumento {
    const datos: DatosSelloDocumento = {
      tituloInstitucional,
      tipoPlano: this.normalizar(tramite.tipo_tramite?.nombre),
      resolucionMunicipal: this.normalizar(tramite.resolucion_municipal),
      fechaResolucion: this.formatearFechaResolucion(tramite.fecha_resolucion),
      zona: this.normalizar(tramite.zona),
      distrito: this.normalizar(tramite.distrito),
      fechaEmision: this.formatearFechaEmision(emision),
      superficieAprobada: tramite.sup_aprobada != null && Number.isFinite(Number(tramite.sup_aprobada)) && Number(tramite.sup_aprobada) >= 0
        ? String(tramite.sup_aprobada) : undefined,
    };
    if (esPropiedadHorizontal(tramite.clasificacion_tramite?.nombre)) {
      const ph = datosPropiedadHorizontal(tramite, tramite.clasificacion_tramite.nombre);
      const tipoReferencia = referenciaPH?.ph_tipo_referencia;
      const referencia = referenciaPH?.ph_referencia?.trim();
      if (!TIPOS_REFERENCIA_PH.some(valor => valor === tipoReferencia) || !referencia || referencia.length > 200) {
        throw new BadRequestException('Seleccione Planta, Bloque o Planta/Bloque y escriba la referencia al aplicar el sello.');
      }
      const referenciaUnidad = referenciaPH?.ph_referencia_unidad?.trim();
      if (ph.ph_tipo_unidad === 'Parqueo') {
        if (!referenciaUnidad || referenciaUnidad.length > 200) {
          throw new BadRequestException('Escriba la referencia del Parqueo, Garaje o Estacionamiento al aplicar el sello.');
        }
      } else if (referenciaPH?.ph_referencia_unidad != null) {
        throw new BadRequestException('La referencia de unidad solo corresponde a Parqueo, Garaje o Estacionamiento.');
      }
      datos.propiedadHorizontal = {
        tipoReferencia: tipoReferencia!.toUpperCase(),
        referencia,
        unidad: ph.ph_tipo_unidad === 'Parqueo' ? ph.ph_denominacion_parqueo! : ph.ph_tipo_unidad!,
        referenciaUnidad: ph.ph_tipo_unidad === 'Parqueo' ? referenciaUnidad : undefined,
      };
    }
    if (esUrbanizacion(tramite.clasificacion_tramite?.nombre)) {
      const manzano = tramite.manzano?.trim();
      const lote = tramite.lote?.trim();
      if (!manzano || !lote || datos.superficieAprobada == null) {
        throw new BadRequestException(
          'Completa Manzano y Lote en Clasificación y Superficie aprobada en Superficies antes de aplicar el sello.',
        );
      }
      datos.urbanizacion = { manzano, lote, superficie: datos.superficieAprobada };
    }
    return datos;
  }

  private generarNombreArchivo(nombreOriginalInterno: string): string {
    const nombreBase = basename(
      nombreOriginalInterno,
      extname(nombreOriginalInterno),
    ).replace(/[^a-zA-Z0-9_-]/g, '_');

    return `${Date.now()}-${randomUUID().slice(0, 8)}-${nombreBase}-sellado.pdf`;
  }

  private generarNombreOriginal(nombreOriginal: string, tipoDocumento: TipoDocumento): string {
    const nombreBase = basename(nombreOriginal, extname(nombreOriginal));
    const sellos = tipoDocumento === TipoDocumento.PLANO ? 'Plano' : 'Resolución';
    const sufijo = ` - copia legalizada (${sellos}).pdf`;
    const limiteNombreBase = 255 - sufijo.length;
    const nombreCorto = Array.from(nombreBase).slice(0, limiteNombreBase).join('').trimEnd();
    return `${nombreCorto}${sufijo}`;
  }

  private normalizar(valor: string | null | undefined): string {
    return valor?.trim().toUpperCase() || '---';
  }

  private formatearFechaResolucion(fecha: string | null): string {
    // Las columnas DATE no tienen zona horaria: evita desplazar la fecha un día.
    const partes = fecha?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : '---';
  }

  private formatearFechaEmision(fecha: Date): string {
    return fecha.toLocaleDateString('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'America/La_Paz',
    });
  }
}
