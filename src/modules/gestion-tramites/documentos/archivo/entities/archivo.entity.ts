import { Tramite } from '../../../tramite/entities/tramite.entity';
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ArchivoEstado } from '../enums/archivo-estado.enum';
import { TipoDocumento } from '../enums/tipo-documento.enum';

@Entity()
@Index('IDX_archivo_codigo', ['codigo'])
@Index('UQ_archivo_codigo_original', ['codigo'], { unique: true, where: 'NOT es_sellado' })
export class Archivo {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'uuid', nullable: true })
  codigo: string | null;

  @Column({ type: 'varchar', length: 255 })
  nombre: string;

  @Column({ type: 'varchar', length: 255 })
  nombre_original: string;

  @Column({ type: 'varchar', length: 500 })
  ruta: string;

  @Column({ type: 'int', nullable: true })
  tramite_id: number | null;

  @ManyToOne(() => Tramite, (tramite: Tramite) => tramite.archivos, { nullable: true })
  @JoinColumn({ name: 'tramite_id' })
  tramite: Tramite | null;

  @Column({
    type: 'enum',
    enum: ArchivoEstado,
    default: ArchivoEstado.PENDIENTE,
  })
  estado: ArchivoEstado;

  @Column({ type: 'boolean', default: false })
  es_sellado: boolean;

  @Column({ type: 'enum', enum: TipoDocumento, enumName: 'tipo_documento', nullable: true })
  tipo_documento: TipoDocumento | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  ph_tipo_referencia: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  ph_referencia: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  ph_referencia_unidad: string | null;
  
  @CreateDateColumn({ name: 'fecha_registro' })
  fecha_registro: Date;
}
