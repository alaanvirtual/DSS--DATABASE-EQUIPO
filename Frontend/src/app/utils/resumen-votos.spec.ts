import { resultadoVotacion, votoValido, yaVoto } from './resumen-votos';
import { Voto } from '../models/voto';
import { Categoria } from '../models/categoria';

describe('resultadoVotacion', () => {
  const cat1 = { id: 1 } as Categoria;
  const cat2 = { id: 2 } as Categoria;
  const votos: Voto[] = [
    { idproy: 1, idcat: 1, idusuario: 1, voto: 50 },
    { idproy: 1, idcat: 1, idusuario: 2, voto: 30 },
    { idproy: 1, idcat: 1, idusuario: 3, voto: 40 },
    { idproy: 1, idcat: 2, idusuario: 1, voto: 10 }
  ];

  it('calcula total y promedio de una categoría', () => {
    expect(resultadoVotacion(votos, cat1)).toEqual({ categoria: cat1, promedio: 40, totalVotos: 3 });
  });

  it('ignora votos de otras categorías', () => {
    expect(resultadoVotacion(votos, cat2)).toEqual({ categoria: cat2, promedio: 10, totalVotos: 1 });
  });

  it('regresa ceros si la categoría no tiene votos', () => {
    const cat99 = { id: 99 } as Categoria;
    expect(resultadoVotacion(votos, cat99)).toEqual({ categoria: cat99, promedio: 0, totalVotos: 0 });
  });

  it('redondea el promedio a dos decimales', () => {
    const v: Voto[] = [
      { idproy: 1, idcat: 1, idusuario: 1, voto: 1 },
      { idproy: 1, idcat: 1, idusuario: 2, voto: 2 },
      { idproy: 1, idcat: 1, idusuario: 3, voto: 2 }
    ];
    expect(resultadoVotacion(v, cat1).promedio).toBe(1.67);
  });
});

describe('votoValido', () => {
  it('acepta valores entre 0 y 100', () => {
    expect(votoValido(0)).toBeTrue();
    expect(votoValido(50)).toBeTrue();
    expect(votoValido(100)).toBeTrue();
  });

  it('rechaza valores fuera de rango o no numéricos', () => {
    expect(votoValido(-1)).toBeFalse();
    expect(votoValido(101)).toBeFalse();
    expect(votoValido(NaN)).toBeFalse();
  });
});

describe('yaVoto', () => {
  const votos: Voto[] = [
    { idproy: 1, idcat: 1, idusuario: 1, voto: 80 }
  ];

  it('regresa true si el usuario ya votó en la categoría', () => {
    expect(yaVoto(votos, 1, 1)).toBeTrue();
  });

  it('regresa false si no ha votado en esa categoría', () => {
    expect(yaVoto(votos, 1, 2)).toBeFalse();
    expect(yaVoto(votos, 2, 1)).toBeFalse();
  });
});