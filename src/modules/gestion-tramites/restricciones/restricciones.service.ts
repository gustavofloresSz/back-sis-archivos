import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Restriccion } from './entities/restriccion.entity';
import { Tramite } from '../tramite/entities/tramite.entity';
import { Usuario } from '../../usuarios/entities/usuario.entity';
import { obtenerInstitucionRestringida, validarOperacionPermitida } from '../../usuarios/policies/acceso-institucional.policy';
import { LevantamientoPendienteDto } from './dto/restriccion.dto';

@Injectable()
export class RestriccionesService {
  constructor(@InjectRepository(Restriccion) private readonly repository: Repository<Restriccion>) {}

  private async verificarAcceso(manager: EntityManager, tramiteId: number, usuario: Usuario, escritura = false) {
    if (escritura) validarOperacionPermitida(usuario);
    const institucionId = escritura ? usuario.institucion_id : obtenerInstitucionRestringida(usuario);
    const existe = await manager.exists(Tramite, { where: institucionId === null ? { id: tramiteId } : {
      id: tramiteId, usuario_registro: { institucion_id: institucionId },
    } });
    if (!existe) throw new NotFoundException('Trámite no encontrado');
  }

  async listar(tramiteId: number, usuario: Usuario) {
    await this.verificarAcceso(this.repository.manager, tramiteId, usuario);
    return this.repository.find({ where: { tramite_id: tramiteId },
      relations: { usuario_registro: true, usuario_levantamiento: true },
      order: { fecha_registro: 'DESC', id: 'DESC' },
    });
  }

  async registrar(tramiteId: number, texto: string, usuario: Usuario) {
    await this.repository.manager.transaction(async manager => {
      await this.verificarAcceso(manager, tramiteId, usuario, true);
      await this.registrarPendientes(manager, tramiteId, [texto], usuario.id);
    });
    return this.listar(tramiteId, usuario);
  }

  async levantar(tramiteId: number, id: number, motivo: string, usuario: Usuario) {
    await this.repository.manager.transaction(async manager => {
      await this.verificarAcceso(manager, tramiteId, usuario, true);
      await this.levantarPendientes(manager, tramiteId, [{ id, motivo_levantamiento: motivo }], usuario.id);
    });
    return this.listar(tramiteId, usuario);
  }

  async registrarPendientes(manager: EntityManager, tramiteId: number, textos: string[] = [], usuarioId: number) {
    for (const texto of textos ?? []) {
      if (!texto.trim()) throw new BadRequestException('Escriba la restricción.');
      await manager.insert(Restriccion, { tramite_id: tramiteId, restriccion: texto.trim(), usuario_registro_id: usuarioId });
    }
  }

  async levantarPendientes(manager: EntityManager, tramiteId: number, pendientes: LevantamientoPendienteDto[] = [], usuarioId: number) {
    // El orden de bloqueo evita conflictos cuando se levantan varias a la vez.
    for (const pendiente of [...(pendientes ?? [])].sort((a, b) => a.id - b.id)) {
      if (!pendiente.motivo_levantamiento.trim()) throw new BadRequestException('Escriba el motivo del levantamiento.');
      const registro = await manager.findOne(Restriccion, {
        where: { id: pendiente.id, tramite_id: tramiteId }, lock: { mode: 'pessimistic_write' },
      });
      if (!registro) throw new NotFoundException('Restricción no encontrada');
      if (registro.fecha_levantamiento) throw new BadRequestException('Esta restricción ya fue levantada.');
      await manager.update(Restriccion, registro.id, {
        motivo_levantamiento: pendiente.motivo_levantamiento.trim(),
        usuario_levantamiento_id: usuarioId, fecha_levantamiento: () => 'CURRENT_TIMESTAMP',
      });
    }
  }
}
