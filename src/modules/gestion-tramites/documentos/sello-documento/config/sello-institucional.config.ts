import { BadRequestException } from '@nestjs/common';
import type { Institucion } from '../../../../organizacion/institucion/entities/institucion.entity';

export interface TitulosSelloInstitucional {
  plano: string;
  resolucion: string;
}

// Las dos plantillas comparten su contenido; solo cambia el encabezado institucional.
export function obtenerTitulosSelloInstitucional(
  institucion: Pick<Institucion, 'nombre' | 'sigla'> | null | undefined,
): TitulosSelloInstitucional {
  if (!institucion?.nombre?.trim() || !institucion.sigla?.trim()) {
    throw new BadRequestException('No se pudo identificar la institución del trámite para generar el sello.');
  }

  const sigla = institucion.sigla.trim().toUpperCase();
  if (sigla === 'CTRL') {
    const titulo = 'DIRECCIÓN DE GESTIÓN URBANA Y TERRITORIAL';
    return { plano: titulo, resolucion: titulo };
  }

  const distrito = /^D-?([1-9]\d*)$/.exec(sigla)?.[1];
  if (distrito) {
    return {
      plano: `SUB ALCALDÍA URBANO D-${distrito}`,
      resolucion: `SUB ALCALDÍA DISTRITO ${distrito}`,
    };
  }

  if (sigla.replace(/[\s-]/g, '') === 'DLAVALAVA') {
    const titulo = 'SUB ALCALDÍA URBANO D-LAVA LAVA';
    return { plano: titulo, resolucion: titulo };
  }

  const titulo = institucion.nombre.trim().replace(/\s+/g, ' ').toUpperCase();
  return { plano: titulo, resolucion: titulo };
}
