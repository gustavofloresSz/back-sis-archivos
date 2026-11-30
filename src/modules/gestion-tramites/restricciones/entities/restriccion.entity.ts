import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Tramite } from '../../tramite/entities/tramite.entity';
import { Usuario } from '../../../usuarios/entities/usuario.entity';

@Entity('restricciones')
export class Restriccion {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'int' }) tramite_id: number;
  @Column({ type: 'text' }) restriccion: string;
  @Column({ type: 'int' }) usuario_registro_id: number;
  @CreateDateColumn({ type: 'timestamptz' }) fecha_registro: Date;
  @Column({ type: 'text', nullable: true }) motivo_levantamiento: string | null;
  @Column({ type: 'int', nullable: true }) usuario_levantamiento_id: number | null;
  @Column({ type: 'timestamptz', nullable: true }) fecha_levantamiento: Date | null;

  @ManyToOne(() => Tramite, tramite => tramite.restricciones, { nullable: false })
  @JoinColumn({ name: 'tramite_id' }) tramite: Tramite;
  @ManyToOne(() => Usuario, { nullable: false })
  @JoinColumn({ name: 'usuario_registro_id' }) usuario_registro: Usuario;
  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'usuario_levantamiento_id' }) usuario_levantamiento: Usuario | null;
}
