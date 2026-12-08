import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import {
  InvestigationEventDetail,
  InvestigationFilters,
  InvestigationOptions,
  InvestigationResult,
} from './investigation.models';

@Injectable({ providedIn: 'root' })
export class InvestigationApi {
  private readonly api = inject(ApiClient);

  options() {
    return this.api.get<InvestigationOptions>(API_ENDPOINTS.securityIntelligence.investigationOptions);
  }

  /** Solo envía los filtros con valor: el backend aplica sus valores por defecto. */
  investigate(filters: InvestigationFilters) {
    const body: Partial<InvestigationFilters> = {};
    if (filters.date_from) body.date_from = filters.date_from;
    if (filters.date_to) body.date_to = filters.date_to;
    if (filters.person) body.person = filters.person;
    if (filters.unit) body.unit = filters.unit;
    return this.api.post<Partial<InvestigationFilters>, InvestigationResult>(
      API_ENDPOINTS.securityIntelligence.investigations,
      body,
    );
  }

  eventDetail(source: string, id: string) {
    return this.api.get<InvestigationEventDetail>(API_ENDPOINTS.securityIntelligence.investigationEvent(source, id));
  }
}
