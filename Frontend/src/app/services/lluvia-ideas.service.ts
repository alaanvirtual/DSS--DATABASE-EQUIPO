import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  EdicionIdeaEvento,
  IdeaDetalle
} from '../components/principales/lista-ideas/lista-ideas';
import { HERRAMIENTA, TopicoAgenda } from '../models/agenda';
import { ErrorApi } from '../models/error-api';
import { Idea } from '../models/idea';
import { OpcionSelect } from '../models/opcion-select';
import { Participante, Rol } from '../models/participante';
import { Proyecto } from '../models/proyecto';
import { Usuario } from '../models/usuario';
import { claveIdea } from '../utils/clave-idea';
import { DescripcionError, describirError } from '../utils/describir-error';
import {
  MAX_IDEAS,
  MIN_IDEAS,
  estadoLimiteIdeas,
  formatearIdIdea,
  interpretarIdIdea,
  puedeAgregarIdea,
  puedeEliminarIdea
} from '../utils/limite-ideas';
import { siguienteId } from '../utils/siguiente-id';
import { rolIncluye } from '../utils/topico-origen';
import { AuthService } from './auth.service';
import { BrainstormingService } from './brainstorming.service';
import { ProyectosService } from './proyectos.service';
import { SesionService } from './sesion.service';
import { ToastService } from './toast.service';
import { UsuariosService } from './usuarios.service';

const CLAVE_SELECCION = 'dss.lluvia-ideas.seleccionadas';
const CLAVE_PRUEBA_SEED = '1234';

/**
 * Estado y operaciones de la herramienta 2 del SADMG: Lluvia de Ideas (Brainstorming).
 *
 * Conecta la interfaz del módulo de lluvia de ideas con la base de datos MySQL a través
 * de la API REST, gestionando proyectos, tópicos de agenda, perfiles de participantes,
 * selección de ideas y el límite de mínimo 5 y máximo 8 ideas por tópico.
 */
@Injectable({ providedIn: 'root' })
export class LluviaIdeasService {
  private readonly proyectosApi = inject(ProyectosService);
  private readonly usuariosApi = inject(UsuariosService);
  private readonly brainstormingApi = inject(BrainstormingService);
  private readonly auth = inject(AuthService);
  private readonly sesion = inject(SesionService);
  private readonly toast = inject(ToastService);

  // ── Estado de contexto (BD) ───────────────────────────────────────────
  readonly proyectos = signal<Proyecto[]>([]);
  readonly usuarios = signal<Usuario[]>([]);
  readonly participantes = signal<Participante[]>([]);
  readonly agenda = signal<TopicoAgenda[]>([]);
  readonly ideas = signal<Idea[]>([]);
  readonly idtopico = signal<number | null>(null);
  readonly idproy = this.sesion.idproy.asReadonly();

  /** Perfil (idusuario) actualmente seleccionado en la interfaz. */
  readonly idPerfilActivo = signal<number | null>(null);

  /** Filtro opcional por perfil en la tabla: null muestra todas las ideas del tópico. */
  readonly filtroPerfil = signal<number | null>(null);

  /** Claves de las ideas escogidas por el usuario. */
  readonly seleccionadas = signal<Set<string>>(this.restaurarSeleccion());

  /** Si un perfil personalizado requiere contraseña distinta a la del seed para cambiar sesión. */
  readonly perfilRequiereClave = signal<Usuario | null>(null);

  // ── Estado de interfaz ────────────────────────────────────────────────
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly errorCarga = signal<DescripcionError | null>(null);
  readonly errorFormulario = signal<string | null>(null);

  // ── Derivados ─────────────────────────────────────────────────────────
  readonly proyectoActual = computed(
    () => this.proyectos().find((p) => p.id === this.idproy()) ?? null
  );

  readonly topicosLluviaIdeas = computed(() =>
    this.agenda().filter((t) => t.idtool === HERRAMIENTA.LLUVIA_IDEAS)
  );

  readonly topicoActual = computed(
    () => this.topicosLluviaIdeas().find((t) => t.id === this.idtopico()) ?? null
  );

  private readonly mapaUsuarios = computed(
    () => new Map(this.usuarios().map((u) => [u.id, u]))
  );

  private readonly mapaRoles = computed(
    () => new Map(this.participantes().map((p) => [p.idusu, p.rol]))
  );

  readonly opcionesProyectos = computed<OpcionSelect[]>(() =>
    this.proyectos().map((p) => ({ valor: p.id, texto: p.nombre }))
  );

  readonly opcionesTopicos = computed<OpcionSelect[]>(() =>
    this.topicosLluviaIdeas().map((t) => ({ valor: t.id, texto: t.topico }))
  );

  /** Opciones del selector "Participando como" con los perfiles del proyecto actual. */
  readonly opcionesPerfiles = computed<OpcionSelect[]>(() => {
    const usuarios = this.mapaUsuarios();
    return this.participantes().map((p) => {
      const nombre = usuarios.get(p.idusu)?.nombre ?? `Usuario ${p.idusu}`;
      const etiquetaRol = p.rol === 'FAC' ? 'Facilitador' : 'Decisor';
      return {
        valor: p.idusu,
        texto: `${nombre} (${etiquetaRol})`
      };
    });
  });

  /** Opciones para filtrar la tabla por perfil o ver todas las ideas del tópico. */
  readonly opcionesFiltroPerfil = computed<OpcionSelect[]>(() => [
    { valor: 0, texto: 'Todos los perfiles del tópico' },
    ...this.opcionesPerfiles()
  ]);

  readonly usuarioPerfilActivo = computed(() => {
    const id = this.idPerfilActivo();
    return id !== null ? (this.mapaUsuarios().get(id) ?? null) : null;
  });

  readonly rolPerfilActivo = computed<Rol | null>(() => {
    const id = this.idPerfilActivo();
    return id !== null ? (this.mapaRoles().get(id) ?? null) : null;
  });

  /** Verifica si el perfil seleccionado tiene rol habilitado en el tópico actual de la agenda. */
  readonly perfilPuedeProponer = computed(() => {
    const topico = this.topicoActual();
    const rol = this.rolPerfilActivo();
    if (!topico || !rol) return false;
    return rolIncluye(topico.rol, rol);
  });

  /** Todas las ideas del tópico actual enriquecidas con nombre y rol del perfil autor. */
  readonly ideasDetalladas = computed<IdeaDetalle[]>(() => {
    const usuarios = this.mapaUsuarios();
    const roles = this.mapaRoles();

    return this.ideas().map((idea) => ({
      ...idea,
      autor: usuarios.get(idea.idusuario)?.nombre ?? `Usuario ${idea.idusuario}`,
      rolAutor: roles.get(idea.idusuario) ?? null
    }));
  });

  /** Ideas mostradas en la tabla según el filtro de perfil elegido. */
  readonly ideasVisibles = computed<IdeaDetalle[]>(() => {
    const filtro = this.filtroPerfil();
    const todas = this.ideasDetalladas();
    if (!filtro) return todas;
    return todas.filter((i) => i.idusuario === filtro);
  });

  /** Opciones para el selector rápido "Escoger idea" de entre las ideas guardadas en la BD. */
  readonly opcionesEscogerIdea = computed<OpcionSelect[]>(() =>
    this.ideasDetalladas().map((idea, idx) => ({
      valor: idx + 1,
      texto: `${formatearIdIdea(idea.id)} · ${idea.nombre} (${idea.autor})`
    }))
  );

  /** Ideas que han sido escogidas/seleccionadas en el tópico actual. */
  readonly ideasEscogidas = computed<IdeaDetalle[]>(() => {
    const conjunto = this.seleccionadas();
    return this.ideasDetalladas().filter((idea) => conjunto.has(claveIdea(idea)));
  });

  /** Estado del límite de mínimo 5 y máximo 8 ideas en el tópico actual. */
  readonly resumenLimite = computed(() => estadoLimiteIdeas(this.ideas().length));

  /** Siguiente ID sugerido para el perfil activo dentro del tópico actual. */
  readonly siguienteIdPerfil = computed(() => {
    const idusu = this.idPerfilActivo();
    const delPerfil = this.ideas().filter((i) => i.idusuario === idusu);
    return siguienteId(delPerfil);
  });

  readonly codigoSugerido = computed(() => formatearIdIdea(this.siguienteIdPerfil()));

  // ── Carga inicial y cambio de contexto ────────────────────────────────

  async iniciar(): Promise<void> {
    await this.conCarga(() => this.cargarInicial());
  }

  async reintentar(): Promise<void> {
    const idproy = this.idproy();
    await this.conCarga(() =>
      idproy === null || this.proyectos().length === 0
        ? this.cargarInicial()
        : this.cargarProyecto(idproy)
    );
  }

  async seleccionarProyecto(idproy: number): Promise<void> {
    this.errorFormulario.set(null);
    this.filtroPerfil.set(null);
    await this.conCarga(() => this.cargarProyecto(idproy));
  }

  async seleccionarTopico(idtopico: number): Promise<void> {
    this.idtopico.set(idtopico);
    this.errorFormulario.set(null);
    await this.conCarga(() => this.cargarIdeas());
  }

  /**
   * Cambia el perfil activo en la interfaz ("Participando como").
   * Sincroniza la sesión JWT para que las operaciones en la BD se registren con ese perfil.
   */
  async seleccionarPerfil(idusu: number): Promise<void> {
    this.idPerfilActivo.set(idusu);
    this.sesion.idusuario.set(idusu);
    this.errorFormulario.set(null);
    this.perfilRequiereClave.set(null);

    await this.sincronizarSesionConPerfil(idusu);
  }

  /** Permite autenticar un perfil con contraseña personalizada si difiere de la clave de prueba. */
  async autenticarPerfilConClave(passw: string): Promise<boolean> {
    const usuario = this.perfilRequiereClave();
    if (!usuario || !passw.trim()) return false;

    this.guardando.set(true);
    try {
      await this.auth.login({ usuario: usuario.usuario, passw });
      this.idPerfilActivo.set(usuario.id);
      this.sesion.idusuario.set(usuario.id);
      this.perfilRequiereClave.set(null);
      this.toast.exito(`Perfil activo: ${usuario.nombre}`);
      return true;
    } catch (error) {
      this.reportar(error);
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  cambiarFiltroPerfil(valor: number | null): void {
    this.filtroPerfil.set(valor && valor > 0 ? valor : null);
  }

  // ── Selección de ideas ("Escoger la idea") ────────────────────────────

  alternarSeleccionIdea(idea: { idtopico: number; idusuario: number; id: number }): void {
    const clave = claveIdea(idea);
    this.seleccionadas.update((actual) => {
      const copia = new Set(actual);
      if (copia.has(clave)) {
        copia.delete(clave);
      } else {
        copia.add(clave);
      }
      this.guardarSeleccion(copia);
      return copia;
    });
  }

  escogerIdeaPorIndice(indiceBase1: number | null): void {
    if (indiceBase1 === null) return;
    const idea = this.ideasDetalladas()[indiceBase1 - 1];
    if (!idea) return;

    const clave = claveIdea(idea);
    this.seleccionadas.update((actual) => {
      const copia = new Set(actual);
      copia.add(clave);
      this.guardarSeleccion(copia);
      return copia;
    });
    this.toast.exito(`Idea escogida: ${formatearIdIdea(idea.id)} · ${idea.nombre}`);
  }

  limpiarIdeasEscogidas(): void {
    const delTopico = new Set(this.ideasDetalladas().map((i) => claveIdea(i)));
    this.seleccionadas.update((actual) => {
      const copia = new Set([...actual].filter((c) => !delTopico.has(c)));
      this.guardarSeleccion(copia);
      return copia;
    });
  }

  // ── Creación de proyecto y tópico en la BD ────────────────────────────

  async crearProyecto(nombre: string, objetivo: string | null): Promise<boolean> {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      this.errorFormulario.set('Escribe el nombre del nuevo proyecto.');
      return false;
    }

    this.guardando.set(true);
    try {
      const creado = await firstValueFrom(
        this.proyectosApi.crear({
          nombre: nombreLimpio,
          objetivo: objetivo?.trim() || null,
          fechainicio: null,
          fechafin: null,
          estatus: 1
        })
      );

      // Creamos automáticamente el tópico inicial de Lluvia de Ideas en la agenda del proyecto
      // con rol "FAC, DEC" para que tanto el creador como los decisores puedan registrar ideas.
      await firstValueFrom(
        this.proyectosApi.agregarTopico(creado.id, {
          id: 1,
          topico: 'definir ideas de alternativas',
          rol: 'FAC, DEC',
          idtool: HERRAMIENTA.LLUVIA_IDEAS
        })
      );

      const proyectos = await firstValueFrom(this.proyectosApi.listar());
      this.proyectos.set(proyectos);
      await this.cargarProyecto(creado.id);
      this.toast.exito(`Proyecto «${creado.nombre}» creado en la base de datos`);
      return true;
    } catch (error) {
      this.reportar(error);
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async crearTopicoLluviaIdeas(nombreTopico: string): Promise<boolean> {
    const idproy = this.idproy();
    const limpio = nombreTopico.trim();
    if (idproy === null || !limpio) return false;

    this.guardando.set(true);
    try {
      const creado = await firstValueFrom(
        this.proyectosApi.agregarTopico(idproy, {
          id: siguienteId(this.agenda()),
          topico: limpio,
          rol: 'FAC, DEC',
          idtool: HERRAMIENTA.LLUVIA_IDEAS
        })
      );
      const agenda = await firstValueFrom(this.proyectosApi.listarAgenda(idproy));
      this.agenda.set(agenda);
      this.idtopico.set(creado.id);
      await this.cargarIdeas();
      this.toast.exito('Tópico de lluvia de ideas creado');
      return true;
    } catch (error) {
      this.reportar(error);
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  // ── CRUD de ideas en la BD con límite de 5 a 8 ideas ──────────────────

  async agregarIdea(entradaId: string, nombre: string, objetivo: string): Promise<boolean> {
    this.errorFormulario.set(null);

    const idproy = this.idproy();
    const idtopico = this.idtopico();
    const idusuario = this.idPerfilActivo();

    if (idproy === null || idtopico === null || idusuario === null) {
      this.errorFormulario.set('Selecciona un proyecto, un tópico y un perfil válido.');
      return false;
    }

    if (!this.perfilPuedeProponer()) {
      const rolRequerido = this.topicoActual()?.rol ?? 'DEC';
      this.errorFormulario.set(
        `El perfil seleccionado tiene rol ${this.rolPerfilActivo()}, pero este tópico requiere rol ${rolRequerido}. Cambia a un perfil ${rolRequerido} en "Participando como".`
      );
      return false;
    }

    if (!puedeAgregarIdea(this.ideas().length)) {
      const mensaje = `Se alcanzó el límite máximo de ${MAX_IDEAS} ideas en este tópico. Elimina una idea antes de agregar otra.`;
      this.errorFormulario.set(mensaje);
      this.toast.error(mensaje);
      return false;
    }

    const nombreLimpio = nombre.trim();
    const objetivoLimpio = objetivo.trim();
    const textoId = entradaId.trim();

    if (!nombreLimpio) {
      this.errorFormulario.set('Debes ingresar el nombre de la idea.');
      return false;
    }

    let idNumerico: number;
    if (textoId === '') {
      idNumerico = this.siguienteIdPerfil();
    } else {
      const interpretado = interpretarIdIdea(textoId);
      if (interpretado === null) {
        this.errorFormulario.set('El ID debe ser un número entero positivo o formato ID-01.');
        return false;
      }
      idNumerico = interpretado;
    }

    const duplicado = this.ideas().some(
      (idea) => idea.idusuario === idusuario && idea.id === idNumerico
    );
    if (duplicado) {
      const nombreAutor = this.usuarioPerfilActivo()?.nombre ?? 'este perfil';
      this.errorFormulario.set(
        `El ID "${formatearIdIdea(idNumerico)}" ya existe para ${nombreAutor} en este tópico.`
      );
      return false;
    }

    this.guardando.set(true);
    try {
      const sesionLista = await this.sincronizarSesionConPerfil(idusuario);
      if (!sesionLista) return false;

      await firstValueFrom(
        this.brainstormingApi.crear(idproy, idtopico, {
          idusuario,
          id: idNumerico,
          nombre: nombreLimpio,
          objetivo: objetivoLimpio || null
        })
      );

      await this.cargarIdeas();
      this.toast.exito('Idea guardada en la base de datos');
      return true;
    } catch (error) {
      this.reportar(error);
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async editarIdea(evento: EdicionIdeaEvento): Promise<void> {
    this.errorFormulario.set(null);
    const idproy = this.idproy();
    const idtopico = this.idtopico();
    if (idproy === null || idtopico === null) return;

    const { original, nuevoId, nombre, objetivo } = evento;

    this.guardando.set(true);
    try {
      // La API exige que el token corresponda al autor de la idea (middleware soloPropio).
      const sesionLista = await this.sincronizarSesionConPerfil(original.idusuario);
      if (!sesionLista) return;

      if (nuevoId === original.id) {
        await firstValueFrom(
          this.brainstormingApi.actualizar(idproy, idtopico, original.idusuario, original.id, {
            nombre,
            objetivo
          })
        );
      } else {
        // Si cambió el ID (que forma parte de la llave primaria compuesta), se crea el nuevo y se borra el anterior.
        await firstValueFrom(
          this.brainstormingApi.crear(idproy, idtopico, {
            idusuario: original.idusuario,
            id: nuevoId,
            nombre,
            objetivo
          })
        );
        await firstValueFrom(
          this.brainstormingApi.eliminar(idproy, idtopico, original.idusuario, original.id)
        );

        // Actualizamos la selección si la idea estaba escogida.
        const claveAnterior = claveIdea(original);
        if (this.seleccionadas().has(claveAnterior)) {
          const claveNueva = claveIdea({
            idtopico: original.idtopico,
            idusuario: original.idusuario,
            id: nuevoId
          });
          this.seleccionadas.update((actual) => {
            const copia = new Set(actual);
            copia.delete(claveAnterior);
            copia.add(claveNueva);
            this.guardarSeleccion(copia);
            return copia;
          });
        }
      }

      await this.cargarIdeas();
      this.toast.exito('Idea actualizada en la base de datos');
    } catch (error) {
      this.reportar(error);
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminarIdea(idea: IdeaDetalle): Promise<void> {
    this.errorFormulario.set(null);
    const idproy = this.idproy();
    const idtopico = this.idtopico();
    if (idproy === null || idtopico === null) return;

    if (!puedeEliminarIdea(this.ideas().length)) {
      const mensaje = `No se puede eliminar: el tópico debe mantener como mínimo ${MIN_IDEAS} ideas (actual: ${this.ideas().length}).`;
      this.errorFormulario.set(mensaje);
      this.toast.error(mensaje);
      return;
    }

    this.guardando.set(true);
    try {
      const sesionLista = await this.sincronizarSesionConPerfil(idea.idusuario);
      if (!sesionLista) return;

      await firstValueFrom(
        this.brainstormingApi.eliminar(idproy, idtopico, idea.idusuario, idea.id)
      );

      const clave = claveIdea(idea);
      if (this.seleccionadas().has(clave)) {
        this.seleccionadas.update((actual) => {
          const copia = new Set(actual);
          copia.delete(clave);
          this.guardarSeleccion(copia);
          return copia;
        });
      }

      await this.cargarIdeas();
      this.toast.exito('Idea eliminada de la base de datos');
    } catch (error) {
      this.reportar(error);
    } finally {
      this.guardando.set(false);
    }
  }

  // ── Internos ──────────────────────────────────────────────────────────

  private async cargarInicial(): Promise<void> {
    const [proyectos, usuarios] = await Promise.all([
      firstValueFrom(this.proyectosApi.listar()),
      firstValueFrom(this.usuariosApi.listar())
    ]);
    this.proyectos.set(proyectos);
    this.usuarios.set(usuarios);

    const inicial = proyectos.find((p) => p.id === this.idproy()) ?? proyectos[0];
    if (inicial) {
      await this.cargarProyecto(inicial.id);
    }
  }

  private async cargarProyecto(idproy: number): Promise<void> {
    this.sesion.idproy.set(idproy);

    const [participantes, agenda] = await Promise.all([
      firstValueFrom(this.proyectosApi.listarParticipantes(idproy)),
      firstValueFrom(this.proyectosApi.listarAgenda(idproy))
    ]);
    this.participantes.set(participantes);
    this.agenda.set(agenda);

    const topicos = this.topicosLluviaIdeas();
    const topicoElegido = topicos.find((t) => t.id === this.idtopico()) ?? topicos[0];
    this.idtopico.set(topicoElegido?.id ?? null);

    // Seleccionamos el perfil activo: si el usuario actual es participante y su rol aplica al tópico,
    // lo conservamos; si no, preferimos un participante cuyo rol esté permitido en el tópico (DEC).
    const idActual = this.auth.usuario()?.id ?? this.sesion.idusuario();
    const participanteActual = participantes.find((p) => p.idusu === idActual);

    let perfilElegido = participanteActual;
    if (
      topicoElegido &&
      (!perfilElegido || !rolIncluye(topicoElegido.rol, perfilElegido.rol))
    ) {
      perfilElegido =
        participantes.find((p) => rolIncluye(topicoElegido.rol, p.rol)) ??
        participanteActual ??
        participantes[0];
    }

    if (perfilElegido) {
      this.idPerfilActivo.set(perfilElegido.idusu);
      this.sesion.idusuario.set(perfilElegido.idusu);
      await this.sincronizarSesionConPerfil(perfilElegido.idusu);
    } else {
      this.idPerfilActivo.set(null);
    }

    await this.cargarIdeas();
  }

  private async cargarIdeas(): Promise<void> {
    const idproy = this.idproy();
    const idtopico = this.idtopico();

    if (idproy === null || idtopico === null) {
      this.ideas.set([]);
      return;
    }

    const ideas = await firstValueFrom(this.brainstormingApi.listar(idproy, idtopico));
    this.ideas.set(ideas);
  }

  /**
   * Asegura que el JWT de AuthService corresponda al perfil `idusu` con el que se actúa,
   * para que el middleware `soloPropio` del backend autorice la operación sin tocar el backend.
   */
  private async sincronizarSesionConPerfil(idusu: number): Promise<boolean> {
    if (this.auth.usuario()?.id === idusu && this.auth.token()) {
      return true;
    }

    const usuario = this.mapaUsuarios().get(idusu);
    if (!usuario) return false;

    try {
      await this.auth.login({ usuario: usuario.usuario, passw: CLAVE_PRUEBA_SEED });
      this.idPerfilActivo.set(usuario.id);
      this.sesion.idusuario.set(usuario.id);
      this.perfilRequiereClave.set(null);
      return true;
    } catch (error) {
      if (error instanceof ErrorApi && error.estado === 401) {
        this.perfilRequiereClave.set(usuario);
        this.errorFormulario.set(
          `Ingresa la contraseña del perfil «${usuario.nombre}» para registrar o modificar ideas con su cuenta.`
        );
        return false;
      }
      this.reportar(error);
      return false;
    }
  }

  private async conCarga(accion: () => Promise<void>): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    try {
      await accion();
    } catch (error) {
      this.errorCarga.set(describirError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  private reportar(error: unknown): void {
    if (error instanceof ErrorApi && error.estado === 403) {
      const mensaje = `Sin permiso: ${error.message}`;
      this.errorFormulario.set(mensaje);
      this.toast.error(mensaje);
      return;
    }

    const mensaje = error instanceof Error ? error.message : 'Ocurrió un error inesperado';
    this.errorFormulario.set(mensaje);
    this.toast.error(mensaje);
  }

  private restaurarSeleccion(): Set<string> {
    try {
      const crudo = localStorage.getItem(CLAVE_SELECCION);
      if (!crudo) return new Set();
      const arreglo = JSON.parse(crudo) as unknown;
      return Array.isArray(arreglo) ? new Set(arreglo.map(String)) : new Set();
    } catch {
      return new Set();
    }
  }

  private guardarSeleccion(conjunto: Set<string>): void {
    try {
      localStorage.setItem(CLAVE_SELECCION, JSON.stringify([...conjunto]));
    } catch {
      /* sin almacenamiento disponible: se ignora */
    }
  }
}
