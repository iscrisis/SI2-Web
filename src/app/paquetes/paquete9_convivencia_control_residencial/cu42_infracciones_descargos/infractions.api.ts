import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import { CaseDetail, CaseList, InfractionOptions, NewCase } from './infractions.models';

/** Subir evidencias puede tardar más que una petición JSON. */
const UPLOAD_TIMEOUT_MS = 60000;

function formData(fields: Record<string, unknown>, files: File[]): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null && value !== undefined && value !== '') data.append(key, String(value));
  }
  files.forEach((file) => data.append('files', file, file.name));
  return data;
}

@Injectable({ providedIn: 'root' })
export class InfractionsApi {
  private readonly api = inject(ApiClient);
  private readonly urls = API_ENDPOINTS.residentialControl;

  options() { return this.api.get<InfractionOptions>(this.urls.infractionOptions); }

  list(query: { status?: string; search?: string; mine?: boolean } = {}) {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.search) params = params.set('search', query.search);
    if (query.mine) params = params.set('mine', 'true');
    return this.api.get<CaseList>(this.urls.infractionCases, { params });
  }

  get(id: number) { return this.api.get<CaseDetail>(this.urls.infractionCase(id)); }

  create(body: NewCase, files: File[]) {
    return this.api.post<FormData, CaseDetail>(this.urls.infractionCases, formData({ ...body }, files), undefined, UPLOAD_TIMEOUT_MS);
  }

  update(id: number, body: Partial<NewCase>) {
    return this.api.patch<Partial<NewCase>, CaseDetail>(this.urls.infractionCase(id), body);
  }

  addEvidence(id: number, files: File[]) {
    return this.api.post<FormData, CaseDetail>(this.urls.infractionAction(id, 'evidence'), formData({}, files), undefined, UPLOAD_TIMEOUT_MS);
  }

  defend(id: number, statement: string, files: File[]) {
    return this.api.post<FormData, CaseDetail>(this.urls.infractionAction(id, 'defenses'), formData({ statement }, files),
      undefined, UPLOAD_TIMEOUT_MS);
  }

  act(id: number, action: 'request-info' | 'verify' | 'notify' | 'start-review' | 'resolve' | 'archive', body: object = {}) {
    return this.api.post<object, CaseDetail>(this.urls.infractionAction(id, action), body);
  }

  download(id: number, evidenceId: number) { return this.api.getBlob(this.urls.infractionEvidence(id, evidenceId)); }
}
