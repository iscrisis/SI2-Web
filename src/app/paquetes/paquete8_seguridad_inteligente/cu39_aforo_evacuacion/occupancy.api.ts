import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import { DrillDetail, DrillSummary, OccupancyStatus, RollCallEntry } from './occupancy.models';

@Injectable({ providedIn: 'root' })
export class OccupancyApi {
  private readonly api = inject(ApiClient);
  private readonly urls = API_ENDPOINTS.securityIntelligence;

  occupancy() {
    return this.api.get<OccupancyStatus>(this.urls.occupancy);
  }

  setCapacity(maxOccupancy: number) {
    return this.api.put<{ max_occupancy: number }, OccupancyStatus>(this.urls.occupancyCapacity, {
      max_occupancy: maxOccupancy,
    });
  }

  drills() {
    return this.api.get<{ results: DrillSummary[] }>(this.urls.drills);
  }

  drill(id: number) {
    return this.api.get<DrillDetail>(this.urls.drill(id));
  }

  startDrill(notes: string) {
    return this.api.post<{ notes: string }, DrillDetail>(this.urls.drills, { notes });
  }

  confirm(drillId: number, entryId: number) {
    return this.api.post<Record<string, never>, RollCallEntry>(this.urls.confirmEntry(drillId, entryId), {});
  }

  finish(drillId: number) {
    return this.api.post<Record<string, never>, DrillDetail>(this.urls.finishDrill(drillId), {});
  }
}
