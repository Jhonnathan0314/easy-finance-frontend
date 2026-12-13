import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

type QueryParamValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryParamValue | QueryParamValue[]>;

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}${environment.apiPrefix}`;

  get<T>(path: string, params?: QueryParams): Observable<T> {
    return this.http.get<T>(this.url(path), { params: this.toHttpParams(params) });
  }

  getBlob(path: string): Observable<Blob> {
    return this.http.get(this.url(path), { responseType: 'blob' });
  }

  post<TResponse, TBody = unknown>(path: string, body: TBody, options?: { withCredentials?: boolean; headers?: HttpHeaders }): Observable<TResponse> {
    return this.http.post<TResponse>(this.url(path), body, options);
  }

  put<TResponse, TBody = unknown>(path: string, body: TBody, options?: { headers?: HttpHeaders }): Observable<TResponse> {
    return this.http.put<TResponse>(this.url(path), body, options);
  }

  patch<TResponse, TBody = unknown>(path: string, body: TBody, options?: { headers?: HttpHeaders }): Observable<TResponse> {
    return this.http.patch<TResponse>(this.url(path), body, options);
  }

  delete<T>(path: string, options?: { headers?: HttpHeaders }): Observable<T> {
    return this.http.delete<T>(this.url(path), options);
  }

  private url(path: string): string {
    return path.startsWith('/') ? `${this.baseUrl}${path}` : `${this.baseUrl}/${path}`;
  }

  private toHttpParams(params?: QueryParams): HttpParams {
    return Object.entries(params ?? {}).reduce((httpParams, [key, value]) => {
      if (Array.isArray(value)) {
        return value.reduce((withArrayValues, item) => this.appendParam(withArrayValues, key, item), httpParams);
      }

      return this.appendParam(httpParams, key, value);
    }, new HttpParams());
  }

  private appendParam(httpParams: HttpParams, key: string, value: QueryParamValue): HttpParams {
    if (value === null || value === undefined || value === '') {
      return httpParams;
    }

    return httpParams.append(key, String(value));
  }
}
