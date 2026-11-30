import { BadRequestException } from '@nestjs/common';

export const TIPOS_UNIDAD_PH = ['Vivienda', 'Baulera', 'Departamento', 'Parqueo', 'Almacén', 'Oficina', 'Garzonier'] as const;
export const DENOMINACIONES_PARQUEO_PH = ['Parqueo', 'Garaje', 'Estacionamiento'] as const;
export const TIPOS_REFERENCIA_PH = ['Planta', 'Bloque', 'Planta/Bloque'] as const;

export interface DatosPropiedadHorizontal {
  ph_tipo_unidad: string | null;
  ph_denominacion_parqueo: string | null;
  ph_es_duplex: boolean | null;
  ph_niveles_duplex: string | null;
}

export function esPropiedadHorizontal(nombre?: string): boolean {
  return nombre?.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'propiedad horizontal';
}

export function datosPropiedadHorizontal(
  datos: Partial<DatosPropiedadHorizontal>, clasificacion?: string, permitirSinTipo = false,
): DatosPropiedadHorizontal {
  const vacios: DatosPropiedadHorizontal = { ph_tipo_unidad: null, ph_denominacion_parqueo: null, ph_es_duplex: null, ph_niveles_duplex: null };
  if (!esPropiedadHorizontal(clasificacion)) return vacios;
  const tipo = datos.ph_tipo_unidad?.trim();
  if (!tipo && permitirSinTipo && !datos.ph_denominacion_parqueo && !datos.ph_es_duplex && !datos.ph_niveles_duplex) return vacios;
  if (!TIPOS_UNIDAD_PH.some(valor => valor === tipo)) throw new BadRequestException('Seleccione un tipo de unidad de propiedad horizontal válido.');
  const denominacion = datos.ph_denominacion_parqueo?.trim() || null;
  if (tipo === 'Parqueo' && !DENOMINACIONES_PARQUEO_PH.some(valor => valor === denominacion)) {
    throw new BadRequestException('Seleccione Parqueo, Garaje o Estacionamiento.');
  }
  const duplex = datos.ph_es_duplex ?? false;
  if (typeof duplex !== 'boolean') throw new BadRequestException('Es dúplex debe ser un valor booleano.');
  if (duplex && tipo !== 'Vivienda' && tipo !== 'Departamento') throw new BadRequestException('Dúplex solo se aplica a Vivienda o Departamento.');
  const niveles = datos.ph_niveles_duplex?.trim() || null;
  if (duplex && (!niveles || niveles.length > 1000)) throw new BadRequestException('Describa los niveles del dúplex (máximo 1000 caracteres).');
  return { ph_tipo_unidad: tipo!, ph_denominacion_parqueo: tipo === 'Parqueo' ? denominacion : null, ph_es_duplex: duplex, ph_niveles_duplex: duplex ? niveles : null };
}
