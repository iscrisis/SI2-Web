import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import {
  LinkOptions, NewPet, PetDetail, PetOptions, PetQuery, PetSummary, PetSummaryCounts, Requirement,
} from './pets.models';

/** Subir documentos puede tardar más que una petición JSON. */
const UPLOAD_TIMEOUT_MS = 60000;
/** Las acciones de revisión notifican al residente; se les da más margen que a una lectura. */
const ACTION_TIMEOUT_MS = 30000;

export type PetCommand = 'request-correction' | 'approve' | 'reject' | 'transfer' | 'deactivate' | 'links';

@Injectable({ providedIn: 'root' })
export class PetsApi {
  private readonly api = inject(ApiClient);
  private readonly urls = API_ENDPOINTS.residentialControl;

  options() { return this.api.get<PetOptions>(this.urls.petOptions); }

  summary() { return this.api.get<PetSummaryCounts>(this.urls.petSummary); }

  list(query: PetQuery = {}) {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.species) params = params.set('species', query.species);
    if (query.unit_id) params = params.set('unit_id', String(query.unit_id));
    if (query.search) params = params.set('search', query.search);
    return this.api.get<{ results: PetSummary[] }>(this.urls.pets, { params });
  }

  get(id: number) { return this.api.get<PetDetail>(this.urls.pet(id)); }

  create(body: NewPet) { return this.api.post<NewPet, PetDetail>(this.urls.pets, body, undefined, ACTION_TIMEOUT_MS); }

  update(id: number, body: Partial<NewPet>) { return this.api.patch<Partial<NewPet>, PetDetail>(this.urls.pet(id), body); }

  upload(id: number, file: File, requirementId: number | null) {
    const data = new FormData();
    data.append('file', file, file.name);
    if (requirementId) data.append('requirement_id', String(requirementId));
    return this.api.post<FormData, PetDetail>(this.urls.petAction(id, 'documents'), data, undefined, UPLOAD_TIMEOUT_MS);
  }

  download(id: number, documentId: number) { return this.api.getBlob(this.urls.petDocument(id, documentId, 'download')); }

  review(id: number, documentId: number, decision: 'APPROVED' | 'OBSERVED', note = '') {
    return this.api.post<object, PetDetail>(this.urls.petDocument(id, documentId, 'review'), { decision, note },
      undefined, ACTION_TIMEOUT_MS);
  }

  act(id: number, command: PetCommand, body: object = {}) {
    return this.api.post<object, PetDetail>(this.urls.petAction(id, command), body, undefined, ACTION_TIMEOUT_MS);
  }

  linkOptions(id: number) { return this.api.get<LinkOptions>(this.urls.petAction(id, 'links')); }

  requirements() { return this.api.get<{ results: Requirement[] }>(this.urls.petRequirements); }

  saveRequirement(body: Partial<Requirement>, id?: number) {
    return id
      ? this.api.patch<Partial<Requirement>, Requirement>(this.urls.petRequirement(id), body)
      : this.api.post<Partial<Requirement>, Requirement>(this.urls.petRequirements, body);
  }
}
