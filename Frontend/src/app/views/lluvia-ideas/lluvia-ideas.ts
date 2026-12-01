import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  EdicionIdeaEvento,
  IdeaDetalle,
  ListaIdeas
} from '../../components/principales/lista-ideas/lista-ideas';
import { Boton } from '../../components/secundarios/boton/boton';
import { CampoSelect } from '../../components/secundarios/campo-select/campo-select';
import { CampoTexto } from '../../components/secundarios/campo-texto/campo-texto';
import { Esqueleto } from '../../components/secundarios/esqueleto/esqueleto';
import { EstadoError } from '../../components/secundarios/estado-error/estado-error';
import { EstadoVacio } from '../../components/secundarios/estado-vacio/estado-vacio';
import { Icono } from '../../components/secundarios/icono/icono';
import { Insignia } from '../../components/secundarios/insignia/insignia';
import { LluviaIdeasService } from '../../services/lluvia-ideas.service';
import { claveIdea } from '../../utils/clave-idea';
import { formatearIdIdea } from '../../utils/limite-ideas';

/** Vista de la herramienta 2 del SADMG: Lluvia de ideas. Ruta: /lluvia-ideas */
@Component({
  selector: 'app-lluvia-ideas',
  imports: [
    RouterLink,
    Boton,
    CampoSelect,
    CampoTexto,
    Esqueleto,
    EstadoError,
    EstadoVacio,
    Icono,
    Insignia,
    ListaIdeas
  ],
  templateUrl: './lluvia-ideas.html',
  styleUrl: './lluvia-ideas.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LluviaIdeas implements OnInit {
  protected readonly servicio = inject(LluviaIdeasService);

  // Estado del formulario de nueva idea
  protected readonly idIdea = signal('');
  protected readonly nombreIdea = signal('');
  protected readonly objetivoIdea = signal('');

  // Estado para crear un proyecto nuevo en la BD
  protected readonly creandoProyecto = signal(false);
  protected readonly nuevoProyectoNombre = signal('');
  protected readonly nuevoProyectoObjetivo = signal('');

  // Estado para crear un tópico si el proyecto no tiene uno de lluvia de ideas
  protected readonly nuevoTopicoNombre = signal('definir ideas de alternativas');

  // Estado para autenticar un perfil con contraseña personalizada
  protected readonly clavePerfil = signal('');

  // Estado del selector rápido para escoger una idea
  protected readonly ideaEscogidaSelector = signal<number | null>(null);

  protected readonly claveIdea = claveIdea;
  protected readonly formatearIdIdea = formatearIdIdea;

  ngOnInit(): void {
    void this.servicio.iniciar();
  }

  protected alProyecto(id: number | null): void {
    if (id !== null) {
      void this.servicio.seleccionarProyecto(id);
    }
  }

  protected alTopico(id: number | null): void {
    if (id !== null) {
      void this.servicio.seleccionarTopico(id);
    }
  }

  protected alPerfil(idusu: number | null): void {
    if (idusu !== null) {
      void this.servicio.seleccionarPerfil(idusu);
    }
  }

  protected alFiltroPerfil(idusu: number | null): void {
    this.servicio.cambiarFiltroPerfil(idusu);
  }

  protected alEscogerDesdeSelector(indice: number | null): void {
    if (indice !== null) {
      this.servicio.escogerIdeaPorIndice(indice);
      this.ideaEscogidaSelector.set(null);
    }
  }

  protected alternarCrearProyecto(): void {
    this.creandoProyecto.update((v) => !v);
    this.nuevoProyectoNombre.set('');
    this.nuevoProyectoObjetivo.set('');
    this.servicio.errorFormulario.set(null);
  }

  protected async guardarNuevoProyecto(evento?: Event): Promise<void> {
    evento?.preventDefault();
    const exito = await this.servicio.crearProyecto(
      this.nuevoProyectoNombre(),
      this.nuevoProyectoObjetivo()
    );
    if (exito) {
      this.nuevoProyectoNombre.set('');
      this.nuevoProyectoObjetivo.set('');
      this.creandoProyecto.set(false);
    }
  }

  protected async crearTopicoInicial(evento?: Event): Promise<void> {
    evento?.preventDefault();
    await this.servicio.crearTopicoLluviaIdeas(this.nuevoTopicoNombre());
  }

  protected async confirmarClavePerfil(evento?: Event): Promise<void> {
    evento?.preventDefault();
    const exito = await this.servicio.autenticarPerfilConClave(this.clavePerfil());
    if (exito) {
      this.clavePerfil.set('');
    }
  }

  protected async agregarIdea(evento?: Event): Promise<void> {
    evento?.preventDefault();
    const exito = await this.servicio.agregarIdea(
      this.idIdea(),
      this.nombreIdea(),
      this.objetivoIdea()
    );
    if (exito) {
      this.idIdea.set('');
      this.nombreIdea.set('');
      this.objetivoIdea.set('');
    }
  }

  protected async editarIdea(evento: EdicionIdeaEvento): Promise<void> {
    await this.servicio.editarIdea(evento);
  }

  protected async eliminarIdea(idea: IdeaDetalle): Promise<void> {
    await this.servicio.eliminarIdea(idea);
  }
}
