import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import {
  HistoryEvent, ParkingOptions, ParkingSummary, PlateAuthorization, Spot, SpotAction, SpotDetail, Vehicle, VehicleInput,
} from './parking.models';

type Query = Record<string, string | number | undefined | null>;

function params(query: Query): HttpParams {
  return new HttpParams({
    fromObject: Object.fromEntries(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]),
    ),
  });
}

@Injectable({ providedIn: 'root' })
export class ParkingApi {
  private readonly api = inject(ApiClient);
  private readonly urls = API_ENDPOINTS.residentialControl;

  options() { return this.api.get<ParkingOptions>(this.urls.parkingOptions); }
  summary() { return this.api.get<ParkingSummary>(this.urls.parkingSummary); }

  vehicles(query: Query = {}) {
    return this.api.get<{ results: Vehicle[] }>(this.urls.vehicles, { params: params(query) });
  }
  createVehicle(body: VehicleInput) { return this.api.post<VehicleInput, Vehicle>(this.urls.vehicles, body); }
  updateVehicle(id: number, body: Partial<VehicleInput>) {
    return this.api.patch<Partial<VehicleInput>, Vehicle>(this.urls.vehicle(id), body);
  }
  deactivateVehicle(id: number) { return this.api.delete<Vehicle>(this.urls.vehicle(id)); }

  spots(query: Query = {}) {
    return this.api.get<{ results: Spot[] }>(this.urls.spots, { params: params(query) });
  }
  spot(id: number) { return this.api.get<SpotDetail>(this.urls.spot(id)); }
  createSpot(body: { code: string; location: string }) {
    return this.api.post<{ code: string; location: string }, SpotDetail>(this.urls.spots, body);
  }
  updateSpot(id: number, body: { code?: string; location?: string; is_active?: boolean }) {
    return this.api.patch<typeof body, SpotDetail>(this.urls.spot(id), body);
  }
  spotAction(id: number, action: SpotAction, body: object = {}) {
    return this.api.post<object, SpotDetail>(this.urls.spotAction(id, action), body);
  }

  authorization(plate: string) {
    return this.api.get<PlateAuthorization>(this.urls.parkingAuthorizations, { params: params({ plate }) });
  }
  history(query: Query = {}) {
    return this.api.get<{ results: HistoryEvent[] }>(this.urls.parkingHistory, { params: params(query) });
  }
}
