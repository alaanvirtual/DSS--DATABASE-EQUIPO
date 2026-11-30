import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Categoria } from '../../../models/categoria';
import { ResultadoVotacion } from '../../../models/voto';

export interface VotoEmitido {
  idcat: number;
  valor: number;
}

@Component({
  selector: 'app-tablero-votacion',
  templateUrl: './tablero-votacion.html',
  styleUrl: './tablero-votacion.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TableroVotacion {
  readonly categorias = input.required<Categoria[]>();
  readonly resultados = input.required<ResultadoVotacion[]>();
  readonly puedeVotar = input(false);
  readonly guardando = input(false);
  readonly miVoto = input.required<(idcat: number) => number>();
  readonly votar = output<VotoEmitido>();
}