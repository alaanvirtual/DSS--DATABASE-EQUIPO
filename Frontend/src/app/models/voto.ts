import { Categoria } from './categoria';

/** Voto de un decisor sobre una categoría (tabla voting). */
export interface Voto {
  idproy: number;    
  idcat: number;    
  idusuario: number; 
  voto: number;      
}

/** resumen de votos por categoria */
export interface ResultadoVotacion{
    promedio: number;
    categoria: Categoria;
    totalVotos: number;
}