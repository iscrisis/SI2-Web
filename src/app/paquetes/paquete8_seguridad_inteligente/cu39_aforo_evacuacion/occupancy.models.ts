/** CU39 — contratos de la API de aforo y evacuación (paquete 8). */

export type OccupancyLevel = 'unconfigured' | 'normal' | 'warning' | 'full' | 'exceeded';
export type PersonKind = 'RESIDENT' | 'STAFF' | 'VISITOR' | 'OTHER';
export type DrillStatus = 'ACTIVE' | 'FINISHED';

export interface UserRef {
  id: number;
  name: string;
}

export interface PresentPerson {
  identity_key: string;
  person: { id: number; name: string } | null;
  display_name: string;
  kind: PersonKind;
  kind_label: string;
  unit_code: string;
  entered_at: string;
  access_event_id: number;
  flags: string[];
}

export interface DrillCounts {
  total: number;
  confirmed: number;
  pending: number;
}

export interface DrillSummary {
  id: number;
  status: DrillStatus;
  status_label: string;
  notes: string;
  started_at: string;
  started_by: UserRef | null;
  finished_at: string | null;
  finished_by: UserRef | null;
  capacity_at_start: number | null;
  counts: DrillCounts;
}

export interface RollCallEntry {
  id: number;
  person: { id: number; name: string } | null;
  display_name: string;
  kind: PersonKind;
  kind_label: string;
  unit_code: string;
  entered_at: string;
  confirmed: boolean;
  confirmed_at: string | null;
  confirmed_by: UserRef | null;
}

export interface DrillDetail extends DrillSummary {
  entries: RollCallEntry[];
}

export interface OccupancyStatus {
  condominium: { id: number; name: string; timezone: string };
  estimated: boolean;
  as_of: string;
  occupancy: number;
  capacity: number | null;
  capacity_updated_at: string | null;
  level: OccupancyLevel;
  percentage: number | null;
  message: string;
  by_kind: Partial<Record<PersonKind, number>>;
  present: PresentPerson[];
  incomplete: { stale_entries: number; unidentified: number; not_approved: number; truncated: boolean };
  method: { lookback_days: number; presence_window_hours: number; description: string };
  active_drill: DrillSummary | null;
}

/** Permisos que habilitan el módulo (igual que el backend). */
export const CU39_PERMISSIONS = ['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'];
