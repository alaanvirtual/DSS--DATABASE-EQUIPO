import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { IdeaConAutor } from '../../../models/idea';
import { Rol } from '../../../models/participante';
import { claveIdea } from '../../../utils/clave-idea';
import { formatearIdIdea, interpretarIdIdea } from '../../../utils/limite-ideas';
import { Boton } from '../../secundarios/boton/boton';
import { EstadoVacio } from '../../secundarios/estado-vacio/estado-vacio';
import { Icono } from '../../secundarios/icono/icono';
import { Insignia } from '../../secundarios/insignia/insignia';

export interface IdeaDetalle extends IdeaConAutor {
  rolAutor: Rol | null;
}

export interface EdicionIdeaEvento {
  original: IdeaDetalle;
  nuevoId: number;
  nombre: string;
  objetivo: string | null;
}

/**
 * Tabla de ideas de la Lluvia de Ideas (equivalente a ListaIdeas del módulo DSS),
 * conectada a las entidades reales de la base de datos con soporte para escoger ideas,
 * visualizar el perfil autor, editar en línea y eliminar respetando los límites (5 a 8).
 */
@Component({
  selector: 'app-lista-ideas',
  imports: [Boton, EstadoVacio, Icono, Insignia],
  templateUrl: './lista-ideas.html',
  styleUrl: './lista-ideas.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListaIdeas {
  readonly ideas = input.required<readonly IdeaDetalle[]>();
  readonly seleccionadas = input.required<ReadonlySet<string>>();
  readonly idUsuarioActivo = input<number | null>(null);
  readonly puedeEditar = input(true);
  readonly puedeEliminar = input(true);
  readonly guardando = input(false);

  readonly escoger = output<IdeaDetalle>();
  readonly editar = output<EdicionIdeaEvento>();
  readonly eliminar = output<IdeaDetalle>();

  protected readonly claveEditando = signal<string | null>(null);
  protected readonly nuevoId = signal('');
  protected readonly nuevoNombre = signal('');
  protected readonly nuevoObjetivo = signal('');
  protected readonly errorEdicion = signal<string | null>(null);

  protected readonly claveIdea = claveIdea;
  protected readonly formatearIdIdea = formatearIdIdea;

  protected estaSeleccionada(idea: IdeaDetalle): boolean {
    return this.seleccionadas().has(claveIdea(idea));
  }

  protected estaEditando(idea: IdeaDetalle): boolean {
    return this.claveEditando() === claveIdea(idea);
  }

  protected iniciarEdicion(idea: IdeaDetalle): void {
    this.claveEditando.set(claveIdea(idea));
    this.nuevoId.set(formatearIdIdea(idea.id));
    this.nuevoNombre.set(idea.nombre);
    this.nuevoObjetivo.set(idea.objetivo ?? '');
    this.errorEdicion.set(null);
  }

  protected cancelarEdicion(): void {
    this.claveEditando.set(null);
    this.errorEdicion.set(null);
  }

  protected cambiarNuevoId(evento: Event): void {
    this.nuevoId.set((evento.target as HTMLInputElement).value);
    if (this.errorEdicion()) this.errorEdicion.set(null);
  }

  protected cambiarNuevoNombre(evento: Event): void {
    this.nuevoNombre.set((evento.target as HTMLInputElement).value);
    if (this.errorEdicion()) this.errorEdicion.set(null);
  }

  protected cambiarNuevoObjetivo(evento: Event): void {
    this.nuevoObjetivo.set((evento.target as HTMLInputElement).value);
    if (this.errorEdicion()) this.errorEdicion.set(null);
  }

  protected guardarEdicion(original: IdeaDetalle): void {
    const idInterpretado = interpretarIdIdea(this.nuevoId());
    const nombreLimpio = this.nuevoNombre().trim();
    const objetivoLimpio = this.nuevoObjetivo().trim();

    if (idInterpretado === null || !nombreLimpio) {
      this.errorEdicion.set('El ID (ej. ID-01 o 1) y el nombre son obligatorios.');
      return;
    }

    const claveOriginal = claveIdea(original);
    const existeDuplicado = this.ideas().some(
      (item) =>
        claveIdea(item) !== claveOriginal &&
        item.idusuario === original.idusuario &&
        item.id === idInterpretado
    );

    if (existeDuplicado) {
      this.errorEdicion.set(
        `Ya existe una idea con el ID "${formatearIdIdea(idInterpretado)}" para el perfil de ${original.autor}.`
      );
      return;
    }

    this.editar.emit({
      original,
      nuevoId: idInterpretado,
      nombre: nombreLimpio,
      objetivo: objetivoLimpio ? objetivoLimpio : null
    });
    this.claveEditando.set(null);
    this.errorEdicion.set(null);
  }
}
