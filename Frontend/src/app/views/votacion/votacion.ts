import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TableroVotacion, VotoEmitido } from '../../components/principales/tablero-votacion/tablero-votacion';
import { Boton } from '../../components/secundarios/boton/boton';
import { CampoSelect } from '../../components/secundarios/campo-select/campo-select';
import { Insignia } from '../../components/secundarios/insignia/insignia';
import { HERRAMIENTA, TopicoAgenda } from '../../models/agenda';
import { Categoria } from '../../models/categoria';
import { OpcionSelect } from '../../models/opcion-select';
import { Participante } from '../../models/participante';
import { Proyecto } from '../../models/proyecto';
import { Voto } from '../../models/voto';
import { CategoriasService } from '../../services/categorias.service';
import { ProyectosService } from '../../services/proyectos.service';
import { SesionService } from '../../services/sesion.service';
import { ToastService } from '../../services/toast.service';
import { VotoService } from '../../services/voto.service';
import { resultadoVotacion, votoValido, yaVoto } from '../../utils/resumen-votos';
import { rolIncluye } from '../../utils/topico-origen';

@Component({
  selector: 'app-votacion',
  imports: [RouterLink, Boton, CampoSelect, Insignia, TableroVotacion],
  templateUrl: './votacion.html',
  styleUrl: './votacion.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Votacion implements OnInit {
  private readonly proyectosApi = inject(ProyectosService);
  private readonly categoriasApi = inject(CategoriasService);
  private readonly votosApi = inject(VotoService);
  private readonly sesion = inject(SesionService);
  private readonly toast = inject(ToastService);

  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly participantes = signal<Participante[]>([]);
  protected readonly agenda = signal<TopicoAgenda[]>([]);
  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly votos = signal<Voto[]>([]);
  protected readonly idtopico = signal<number | null>(null);
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly idproy = this.sesion.idproy.asReadonly();
  protected readonly idusuario = this.sesion.idusuario.asReadonly();

  private readonly topicosVotacion = computed(() =>
    this.agenda().filter((t) => t.idtool === HERRAMIENTA.VOTACION)
  );

  private readonly topicoActual = computed(() =>
    this.topicosVotacion().find((t) => t.id === this.idtopico())
  );

  private readonly topicoCategorizador = computed(() => {
    const actual = this.topicoActual();
    const categorizadores = this.agenda().filter((t) => t.idtool === HERRAMIENTA.CATEGORIZADOR);
    if (!actual) return categorizadores.at(-1);
    return categorizadores.filter((t) => t.id < actual.id).at(-1) ?? categorizadores.at(-1);
  });

  protected readonly opcionesProyecto = computed<OpcionSelect[]>(() =>
    this.proyectos().map((p) => ({ valor: p.id, texto: p.nombre }))
  );

  protected readonly opcionesTopico = computed<OpcionSelect[]>(() =>
    this.topicosVotacion().map((t) => ({ valor: t.id, texto: t.topico }))
  );

  protected readonly rolActual = computed(
    () => this.participantes().find((p) => p.idusu === this.idusuario())?.rol ?? null
  );

  protected readonly puedeVotar = computed(() => {
    const topico = this.topicoActual();
    const rol = this.rolActual();
    return rol === 'DEC' && !!topico && rolIncluye(topico.rol, rol);
  });

  protected readonly resultados = computed(() =>
    this.categorias()
      .map((c) => resultadoVotacion(this.votos(), c))
      .sort((a, b) => b.promedio - a.promedio)
  );

  protected readonly miVoto = (idcat: number): number =>
    this.votos().find((v) => v.idcat === idcat && v.idusuario === this.idusuario())?.voto ?? 0;

  ngOnInit(): void {
    void this.iniciar();
  }

  protected alProyecto(id: number | null): void {
    if (id !== null) void this.conCarga(() => this.cargarProyecto(id));
  }

  protected alTopico(id: number | null): void {
    if (id === null) return;
    this.idtopico.set(id);
    void this.conCarga(() => this.cargarCategorias());
  }

  protected async votar({ idcat, valor }: VotoEmitido): Promise<void> {
    const idproy = this.idproy();
    const idusuario = this.idusuario();
    if (idproy === null || idusuario === null || !this.puedeVotar()) return;

    if (!votoValido(valor)) {
      this.toast.error('El voto debe estar entre 0 y 100');
      return;
    }

    this.guardando.set(true);
    try {
      const peticion = yaVoto(this.votos(), idusuario, idcat)
        ? this.votosApi.actualizar(idproy, idcat, idusuario, valor)
        : this.votosApi.crear(idproy, idcat, idusuario, valor);
      await firstValueFrom(peticion);

      this.votos.update((lista) => [
        ...lista.filter((v) => !(v.idcat === idcat && v.idusuario === idusuario)),
        { idproy, idcat, idusuario, voto: valor }
      ]);
      this.toast.exito('Voto guardado');
    } catch (error) {
      this.reportar(error);
    } finally {
      this.guardando.set(false);
    }
  }

  private async iniciar(): Promise<void> {
    await this.conCarga(async () => {
      const proyectos = await firstValueFrom(this.proyectosApi.listar());
      this.proyectos.set(proyectos);
      const inicial = proyectos.find((p) => p.id === this.idproy()) ?? proyectos[0];
      if (inicial) await this.cargarProyecto(inicial.id);
    });
  }

  private async cargarProyecto(idproy: number): Promise<void> {
    this.sesion.idproy.set(idproy);

    const [participantes, agenda] = await Promise.all([
      firstValueFrom(this.proyectosApi.listarParticipantes(idproy)),
      firstValueFrom(this.proyectosApi.listarAgenda(idproy))
    ]);
    this.participantes.set(participantes);
    this.agenda.set(agenda);

    if (!participantes.some((p) => p.idusu === this.idusuario())) {
      const preferido = participantes.find((p) => p.rol === 'DEC') ?? participantes[0];
      this.sesion.idusuario.set(preferido?.idusu ?? null);
    }

    const topicos = this.topicosVotacion();
    this.idtopico.set((topicos.find((t) => t.id === this.idtopico()) ?? topicos[0])?.id ?? null);

    await this.cargarCategorias();
  }

  private async cargarCategorias(): Promise<void> {
    const idproy = this.idproy();
    const categorizador = this.topicoCategorizador();

    if (idproy === null || !categorizador) {
      this.categorias.set([]);
      this.votos.set([]);
      return;
    }

    const tablero = await firstValueFrom(this.categoriasApi.cargarTablero(idproy, categorizador.id));
    const categorias = tablero.categorias;

    const votos = (
      await Promise.all(
        categorias.map((c) => firstValueFrom(this.votosApi.listar(idproy, c.id)))
      )
    ).flat();

    this.categorias.set(categorias);
    this.votos.set(votos);
  }

  private async conCarga(accion: () => Promise<void>): Promise<void> {
    this.cargando.set(true);
    try {
      await accion();
    } catch (error) {
      this.reportar(error);
    } finally {
      this.cargando.set(false);
    }
  }

  private reportar(error: unknown): void {
    this.toast.error(error instanceof Error ? error.message : 'Ocurrió un error inesperado');
  }
}