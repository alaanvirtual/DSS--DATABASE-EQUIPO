import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../auth/environment/environment';
import { Idea } from '../models/idea';

export interface CrearIdeaPayload {
  idusuario: number;
  id?: number;
  nombre: string;
  objetivo?: string | null;
}

export interface ActualizarIdeaPayload {
  nombre?: string;
  objetivo?: string | null;
}

@Injectable({ providedIn: 'root' })
export class BrainstormingService {
  private readonly http = inject(HttpClient);

  private url(idproy: number, idtopico: number): string {
    return `${environment.apiUrl}/proyectos/${idproy}/agenda/${idtopico}/brainstorming`;
  }

  /** Ideas propuestas por los decisores en un tópico de lluvia de ideas. */
  listar(idproy: number, idtopico: number): Observable<Idea[]> {
    return this.http.get<Idea[]>(this.url(idproy, idtopico));
  }

  /** Registra una nueva idea en la base de datos para el tópico indicado. */
  crear(idproy: number, idtopico: number, datos: CrearIdeaPayload): Observable<Idea> {
    return this.http.post<Idea>(this.url(idproy, idtopico), datos);
  }

  /** Actualiza el nombre u objetivo de una idea existente en la base de datos. */
  actualizar(
    idproy: number,
    idtopico: number,
    idusuario: number,
    id: number,
    datos: ActualizarIdeaPayload
  ): Observable<Idea> {
    return this.http.patch<Idea>(`${this.url(idproy, idtopico)}/${idusuario}/${id}`, datos);
  }

  /** Elimina una idea de la base de datos. */
  eliminar(idproy: number, idtopico: number, idusuario: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(idproy, idtopico)}/${idusuario}/${id}`);
  }
}
