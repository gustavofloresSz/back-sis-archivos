export interface DatosSelloDocumento {
  tituloInstitucional: string;
  tipoPlano: string;
  resolucionMunicipal: string;
  fechaResolucion: string;
  zona: string;
  distrito: string;
  superficieAprobada?: string;
  propiedadHorizontal?: { tipoReferencia: string; referencia: string; unidad: string; referenciaUnidad?: string };
  urbanizacion?: { manzano: string; lote: string; superficie: string };
  fechaEmision: string;
}
