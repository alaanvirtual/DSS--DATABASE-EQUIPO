import { Injectable, inject} from '@angular/core';
import { Voto } from '../models/voto';
import { HttpClient } from '@angular/common/http';
import { environment } from '../auth/environment/environment';
import { Observable } from 'rxjs';

/** Acceso a la API de Votos (Voto)*/
@Injectable({ providedIn: 'root' })
export class VotoService {
  private readonly http = inject(HttpClient);

  private url(idproy: number, idcat: number): string {
    return `${environment.apiUrl}/proyectos/${idproy}/categorias/${idcat}/votos`;
  }

  listar(idproy: number, idcat: number): Observable<Voto[]> {
    return this.http.get<Voto[]>(this.url(idproy,idcat));
  }

  crear(idproy: number, idcat: number, idusuario: number, voto: number): Observable<Voto> {
    return this.http.post<Voto>(this.url(idproy, idcat),{ idusuario, voto});
  }

  actualizar(idproy: number, idcat: number, idusuario: number, voto: number): Observable<Voto> {
    return this.http.patch<Voto>(`${this.url(idproy,idcat)}/${idusuario}`, {voto});
  }

  eliminar(idproy: number, idcat: number, idusuario: number): Observable<void>{
    return this.http.delete<void>(`${this.url(idproy,idcat)}/${idusuario}`);
  }
}
