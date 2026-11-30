import { Voto, ResultadoVotacion } from '../models/voto';
import { Categoria } from '../models/categoria';

export function resultadoVotacion(votos: Voto[], categoria: Categoria): ResultadoVotacion {
  const deCategoria = votos.filter(v => v.idcat === categoria.id);
  const totalVotos = deCategoria.length;
  if (totalVotos === 0) {
    return { categoria, promedio: 0, totalVotos: 0 };
  }
  const suma = deCategoria.reduce((acc, v) => acc + v.voto, 0);
  return { categoria, promedio: Math.round((suma / totalVotos) * 100) / 100, totalVotos };
}

export function votoValido(voto: number): boolean {
  return Number.isFinite(voto) && voto >= 0 && voto <= 100;
}

export function yaVoto(votos: Voto[], idusuario: number, idcat: number): boolean {
  return votos.some(v => v.idusuario === idusuario && v.idcat === idcat);
}