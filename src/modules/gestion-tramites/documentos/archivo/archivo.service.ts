import { TipoDocumento } from './enums/tipo-documento.enum';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename } from 'node:fs/promises';
import { basename, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { dibujarCodigoArchivo } from './pdf/codigo-archivo';
import { obtenerDirectorioUploads, prepararDirectorioUploads } from './config/archivo-almacenamiento';

import { Archivo } from './entities/archivo.entity';
import { Tramite } from '../../tramite/entities/tramite.entity';
import { ArchivoEstado } from './enums/archivo-estado.enum';
import { Usuario } from '../../../usuarios/entities/usuario.entity';
import {
  obtenerInstitucionRestringida,
  validarOperacionPermitida,
} from '../../../usuarios/policies/acceso-institucional.policy';

export type UploadedFileType = {
  filename: string;
  originalname: string;
  path?: string;
};

@Injectable()
export class ArchivoService {
  private readonly logger = new Logger(ArchivoService.name);

  constructor(
    @InjectRepository(Archivo)
    private readonly archivoRepository: Repository<Archivo>,
  ) {}

  async crearPendiente(file: UploadedFileType, tipoDocumento = TipoDocumento.OTRO) {
    const archivo = this.archivoRepository.create({
      tipo_documento: tipoDocumento,
      nombre: file.filename,
      codigo: randomUUID(),
      nombre_original: file.originalname,
      ruta: file.path ? this.rutaParaPersistir(resolve(file.path)) : file.filename,
      tramite_id: null,
      estado: ArchivoEstado.PENDIENTE,
    });

    return await this.archivoRepository.save(archivo);
  }

  async crearPendientes(files: UploadedFileType[], tiposDocumento?: TipoDocumento[]) {
    if (!files || files.length === 0) {
      return [];
    }

    if (tiposDocumento && tiposDocumento.length !== files.length) throw new BadRequestException('Indique un tipo de documento por cada PDF adjunto.');
    const archivos = files.map((file, indice) =>
      this.archivoRepository.create({
        tipo_documento: tiposDocumento?.[indice] ?? TipoDocumento.OTRO,
        nombre: file.filename,
        codigo: randomUUID(),
        nombre_original: file.originalname,
        ruta: file.path ? this.rutaParaPersistir(resolve(file.path)) : file.filename,
        tramite_id: null,
        estado: ArchivoEstado.PENDIENTE,
      }),
    );

    return await this.archivoRepository.save(archivos);
  }

  async activarArchivo(archivoId: number, tramite: Tramite) {
    const archivo = await this.archivoRepository.findOneBy({ id: archivoId });

    if (!archivo) {
      throw new NotFoundException('Archivo no encontrado');
    }

    await this.moverADirectorioTramite(archivo, tramite, 'documentos');

    archivo.tramite_id = tramite.id;
    archivo.estado = ArchivoEstado.ACTIVO;

    return this.archivoRepository.save(archivo);
  }

  async activarArchivos(archivoIds: number[], tramite: Tramite) {
    if (!archivoIds || archivoIds.length === 0) {
      return [];
    }

    const archivos = await this.archivoRepository.find({
      where: {
        id: In(archivoIds),
      },
    });

    const archivosActivados: Archivo[] = [];

    for (const archivo of archivos) {
      await this.moverADirectorioTramite(archivo, tramite, 'documentos');
      archivo.tramite_id = tramite.id;
      archivo.estado = ArchivoEstado.ACTIVO;
      archivosActivados.push(await this.archivoRepository.save(archivo));
    }

    return archivosActivados;
  }

  async prepararDirectoriosTramite(tramite: Tramite) {
    const uploadsDir = await prepararDirectorioUploads();
    const directorioTramite = this.construirDirectorioTramite(tramite, uploadsDir);
    const documentos = resolve(directorioTramite, 'documentos');
    const sellados = resolve(directorioTramite, 'sellados');

    await Promise.all([
      mkdir(documentos, { recursive: true }),
      mkdir(sellados, { recursive: true }),
    ]);

    return { documentos, sellados };
  }

  resolverRutaFisica(archivo: Archivo): string {
    const uploadsDir = obtenerDirectorioUploads();
    // Los registros anteriores usaban rutas relativas al backend con el prefijo uploads/.
    const rutaGuardada = (archivo.ruta || archivo.nombre).replace(/\\/g, '/');
    const ruta = resolve(uploadsDir, rutaGuardada.replace(/^uploads\//, ''));
    this.rutaParaPersistir(ruta);
    return ruta;
  }

  rutaParaPersistir(rutaAbsoluta: string): string {
    const ruta = relative(obtenerDirectorioUploads(), rutaAbsoluta);
    if (!ruta || ruta === '..' || ruta.startsWith(`..${sep}`) || isAbsolute(ruta)) {
      throw new BadRequestException('La ruta del archivo no es válida');
    }
    return ruta.split(sep).join('/');
  }

  async prepararEntrega(archivo: Archivo) {
    const ruta = this.resolverRutaFisica(archivo);
    const nombre = archivo.nombre_original;
    if (!archivo.codigo || archivo.es_sellado || extname(nombre).toLowerCase() !== '.pdf') {
      return { ruta, nombre };
    }

    // El código se dibuja en una copia de entrega. Los bytes subidos quedan intactos.
    const original = await readFile(ruta).catch((error) => {
      if (error?.code === 'ENOENT') throw new NotFoundException('El archivo no existe en el almacenamiento');
      throw error;
    });
    try {
      const documento = await PDFDocument.load(original);
      await dibujarCodigoArchivo(documento, archivo.codigo);
      return { ruta, nombre, pdf: Buffer.from(await documento.save()) };
    } catch {
      this.logger.warn(`No se pudo imprimir el código en el PDF del archivo ${archivo.id}`);
      return { ruta, nombre };
    }
  }

  async marcarComoHuerfano(archivoId: number, currentUser: Usuario) {
    validarOperacionPermitida(currentUser);
    const archivo = await this.buscarArchivoInstitucional(
      archivoId,
      obtenerInstitucionRestringida(currentUser),
    );

    if (!archivo) {
      throw new NotFoundException('Archivo no encontrado');
    }

    archivo.tramite_id = null;
    // La relación cargada también debe quitarse para que save no restaure el vínculo.
    archivo.tramite = null;
    archivo.estado = ArchivoEstado.HUERFANO;

    return await this.archivoRepository.save(archivo);
  }
  async findAll(currentUser: Usuario) {
    const institucionId = obtenerInstitucionRestringida(currentUser);
    return await this.archivoRepository.find({
      where:
        institucionId === null
          ? { estado: ArchivoEstado.ACTIVO }
          : {
              estado: ArchivoEstado.ACTIVO,
              tramite: {
                usuario_registro: { institucion_id: institucionId },
              },
            },
      relations: {
        tramite: true,
      },
      order: {
        id: 'DESC',
      },
    });
  }

  async findOne(id: number, currentUser: Usuario) {
    const archivo = await this.buscarArchivoInstitucional(
      id,
      obtenerInstitucionRestringida(currentUser),
    );
    if (!archivo) {
      throw new BadRequestException('Archivo no encontrado');
    }
    return archivo;
  }

  async contarPaginas(archivo: Archivo): Promise<{ paginas: number | null }> {
    if (extname(archivo.nombre_original).toLowerCase() !== '.pdf') return { paginas: null };
    try {
      const documento = await PDFDocument.load(await readFile(this.resolverRutaFisica(archivo)));
      return { paginas: documento.getPageCount() };
    } catch {
      // Los documentos antiguos no disponibles no deben impedir consultar los demás.
      return { paginas: null };
    }
  }

  remove(id: number) {
    return `This action removes a #${id} archivo`;
  }

  private buscarArchivoInstitucional(
    archivoId: number,
    institucionId: number | null,
  ) {
    return this.archivoRepository.findOne({
      where:
        institucionId === null
          ? { id: archivoId, estado: ArchivoEstado.ACTIVO }
          : {
              id: archivoId,
              estado: ArchivoEstado.ACTIVO,
              tramite: {
                usuario_registro: { institucion_id: institucionId },
              },
            },
      relations: {
        tramite: true,
      },
    });
  }

  private async moverADirectorioTramite(
    archivo: Archivo,
    tramite: Tramite,
    tipoDirectorio: 'documentos' | 'sellados',
  ): Promise<void> {
    const directorios = await this.prepararDirectoriosTramite(tramite);
    const rutaOrigen = this.resolverRutaFisica(archivo);
    const rutaDestino = resolve(
      directorios[tipoDirectorio],
      basename(archivo.nombre),
    );

    if (rutaOrigen !== rutaDestino) {
      await rename(rutaOrigen, rutaDestino);
    }

    archivo.nombre = basename(archivo.nombre);
    archivo.ruta = this.rutaParaPersistir(rutaDestino);
  }

  private construirDirectorioTramite(tramite: Tramite, uploadsDir: string): string {
    const identificador = this.sanitizarNombreDirectorio(
      `${tramite.id}-${tramite.codigo_tramite}`,
    );

    return resolve(
      uploadsDir,
      'tramites',
      String(tramite.gestion),
      identificador,
    );
  }

  private sanitizarNombreDirectorio(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
  }
}
