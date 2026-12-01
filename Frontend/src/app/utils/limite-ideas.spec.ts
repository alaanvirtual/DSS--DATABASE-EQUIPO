import {
  MAX_IDEAS,
  MIN_IDEAS,
  cumpleMinimoIdeas,
  estadoLimiteIdeas,
  formatearIdIdea,
  interpretarIdIdea,
  puedeAgregarIdea,
  puedeEliminarIdea
} from './limite-ideas';

describe('limite-ideas', () => {
  it('define mínimo 5 y máximo 8 ideas', () => {
    expect(MIN_IDEAS).toBe(5);
    expect(MAX_IDEAS).toBe(8);
  });

  it('evalúa cuándo se puede agregar o eliminar ideas', () => {
    expect(puedeAgregarIdea(4)).toBeTrue();
    expect(puedeAgregarIdea(7)).toBeTrue();
    expect(puedeAgregarIdea(8)).toBeFalse();

    expect(puedeEliminarIdea(4)).toBeFalse();
    expect(puedeEliminarIdea(5)).toBeFalse();
    expect(puedeEliminarIdea(6)).toBeTrue();
    expect(cumpleMinimoIdeas(4)).toBeFalse();
    expect(cumpleMinimoIdeas(5)).toBeTrue();
  });

  it('describe el estado bajo el mínimo cuando hay menos de 5 ideas', () => {
    const estado = estadoLimiteIdeas(3);
    expect(estado.estado).toBe('bajo-minimo');
    expect(estado.faltantesMinimo).toBe(2);
    expect(estado.puedeAgregar).toBeTrue();
    expect(estado.puedeEliminar).toBeFalse();
  });

  it('describe el estado en rango válido entre 5 y 7 ideas', () => {
    const estado = estadoLimiteIdeas(6);
    expect(estado.estado).toBe('en-rango');
    expect(estado.cumpleMinimo).toBeTrue();
    expect(estado.disponiblesMaximo).toBe(2);
    expect(estado.puedeAgregar).toBeTrue();
    expect(estado.puedeEliminar).toBeTrue();
  });

  it('describe el estado máximo alcanzado al llegar a 8 ideas', () => {
    const estado = estadoLimiteIdeas(8);
    expect(estado.estado).toBe('maximo-alcanzado');
    expect(estado.disponiblesMaximo).toBe(0);
    expect(estado.puedeAgregar).toBeFalse();
    expect(estado.puedeEliminar).toBeTrue();
  });

  it('interpreta y formatea identificadores de ideas', () => {
    expect(interpretarIdIdea('3')).toBe(3);
    expect(interpretarIdIdea('ID-03')).toBe(3);
    expect(interpretarIdIdea('id-12')).toBe(12);
    expect(interpretarIdIdea('0')).toBeNull();
    expect(interpretarIdIdea('abc')).toBeNull();
    expect(formatearIdIdea(1)).toBe('ID-01');
    expect(formatearIdIdea(12)).toBe('ID-12');
  });
});
