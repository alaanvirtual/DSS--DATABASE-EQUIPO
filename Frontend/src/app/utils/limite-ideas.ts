/** Mínimo de ideas requeridas en un tópico de lluvia de ideas. */
export const MIN_IDEAS = 5;

/** Máximo de ideas permitidas en un tópico de lluvia de ideas. */
export const MAX_IDEAS = 8;

export type EstadoLimite = 'bajo-minimo' | 'en-rango' | 'maximo-alcanzado';

export interface ResumenLimiteIdeas {
  total: number;
  minimo: number;
  maximo: number;
  estado: EstadoLimite;
  cumpleMinimo: boolean;
  puedeAgregar: boolean;
  puedeEliminar: boolean;
  faltantesMinimo: number;
  disponiblesMaximo: number;
  porcentaje: number;
  mensaje: string;
}

/** Indica si todavía se pueden registrar más ideas sin superar el límite máximo (8). */
export function puedeAgregarIdea(totalIdeas: number): boolean {
  return totalIdeas < MAX_IDEAS;
}

/** Indica si se puede eliminar una idea sin bajar del límite mínimo requerido (5). */
export function puedeEliminarIdea(totalIdeas: number): boolean {
  return totalIdeas > MIN_IDEAS;
}

/** Indica si el total de ideas cumple con el mínimo requerido (5). */
export function cumpleMinimoIdeas(totalIdeas: number): boolean {
  return totalIdeas >= MIN_IDEAS;
}

/** Calcula el estado completo del límite de ideas (mínimo 5 y máximo 8). */
export function estadoLimiteIdeas(totalIdeas: number): ResumenLimiteIdeas {
  const total = Math.max(0, totalIdeas);
  const faltantesMinimo = Math.max(0, MIN_IDEAS - total);
  const disponiblesMaximo = Math.max(0, MAX_IDEAS - total);
  const cumpleMinimo = total >= MIN_IDEAS;
  const puedeAgregar = total < MAX_IDEAS;
  const puedeEliminar = total > MIN_IDEAS;
  const porcentaje = Math.min(100, Math.round((total / MAX_IDEAS) * 100));

  if (total < MIN_IDEAS) {
    const plural = faltantesMinimo === 1 ? 'idea' : 'ideas';
    return {
      total,
      minimo: MIN_IDEAS,
      maximo: MAX_IDEAS,
      estado: 'bajo-minimo',
      cumpleMinimo,
      puedeAgregar,
      puedeEliminar,
      faltantesMinimo,
      disponiblesMaximo,
      porcentaje,
      mensaje: `Mínimo requerido: ${MIN_IDEAS} ideas. Faltan ${faltantesMinimo} ${plural} para completar el mínimo.`
    };
  }

  if (total >= MAX_IDEAS) {
    return {
      total,
      minimo: MIN_IDEAS,
      maximo: MAX_IDEAS,
      estado: 'maximo-alcanzado',
      cumpleMinimo,
      puedeAgregar: false,
      puedeEliminar,
      faltantesMinimo: 0,
      disponiblesMaximo: 0,
      porcentaje: 100,
      mensaje: `Límite máximo alcanzado (${MAX_IDEAS} de ${MAX_IDEAS} ideas). Elimina una idea si deseas registrar otra.`
    };
  }

  const plural = disponiblesMaximo === 1 ? 'idea' : 'ideas';
  return {
    total,
    minimo: MIN_IDEAS,
    maximo: MAX_IDEAS,
    estado: 'en-rango',
    cumpleMinimo,
    puedeAgregar,
    puedeEliminar,
    faltantesMinimo: 0,
    disponiblesMaximo,
    porcentaje,
    mensaje: `Rango válido (${total} de ${MIN_IDEAS}–${MAX_IDEAS} ideas). Puedes agregar hasta ${disponiblesMaximo} ${plural} más.`
  };
}

/**
 * Convierte una entrada como "3", "03", "ID-03" o "#3" en el identificador entero positivo
 * que espera la base de datos. Devuelve null si no es un entero positivo válido.
 */
export function interpretarIdIdea(texto: string): number | null {
  const limpio = texto.trim();
  if (!limpio) return null;

  const coincidencia = /^(?:id[-_\s]*|#)?(\d+)$/i.exec(limpio);
  if (!coincidencia) return null;

  const numero = Number(coincidencia[1]);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

/** Formatea el id numérico de la BD al estilo visual de la interfaz ("ID-01", "ID-02"...). */
export function formatearIdIdea(id: number): string {
  return `ID-${String(id).padStart(2, '0')}`;
}
