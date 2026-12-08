/** CU40 — contratos de la API de investigación (paquete 8). */

export type EventSource = 'access' | 'visit' | 'qr' | 'incident' | 'shift_log' | 'face' | 'audit' | 'camera';
export type EventCategory = 'access' | 'visit' | 'incident' | 'security_log' | 'biometric' | 'audit' | 'camera';
export type EventResult = 'success' | 'denied' | 'failed' | 'review' | 'open' | 'closed' | 'info';
export type FindingLevel = 'high' | 'medium' | 'low';

export interface InvestigationFilters {
  date_from: string;
  date_to: string;
  person: number | null;
  unit: number | null;
}

export interface InvestigationEvent {
  id: string;
  source: EventSource;
  source_label: string;
  category: EventCategory;
  occurred_at: string;
  title: string;
  description: string;
  result: EventResult;
  result_label: string;
  person: { id: number; name: string } | null;
  unit: { id: number; code: string } | null;
  reference: { model: string; id: string; public_code: string };
}

export interface FindingEvidence {
  event_id: string;
  source: EventSource;
  source_label: string;
  occurred_at: string;
  title: string;
  result_label: string;
}

export interface InvestigationFinding {
  rule: string;
  level: FindingLevel;
  level_label: string;
  title: string;
  explanation: string;
  event_count: number;
  first_at: string;
  last_at: string;
  evidence: FindingEvidence[];
  requires_human_review: boolean;
}

export interface InvestigationResult {
  condominium: { id: number; name: string; timezone: string };
  filters: {
    date_from: string;
    date_to: string;
    person: { id: number; name: string } | null;
    unit: { id: number; code: string } | null;
  };
  summary: {
    total_events: number;
    by_source: { source: EventSource; label: string; count: number; total: number; truncated: boolean }[];
    by_result: { result: EventResult; label: string; count: number }[];
    findings_by_level: Record<FindingLevel, number>;
    text: string;
    notes: string[];
    has_sufficient_evidence: boolean;
  };
  findings: InvestigationFinding[];
  events: InvestigationEvent[];
}

export interface InvestigationOptions {
  condominium: { id: number; name: string; timezone: string };
  defaults: { date_from: string; date_to: string };
  limits: { max_range_days: number; events_per_source: number };
  people: { id: number; name: string; kind: string }[];
  units: { id: number; code: string }[];
  sources: { key: EventSource; label: string }[];
  rules: { key: string; label: string }[];
}

export interface InvestigationEventDetail {
  event: InvestigationEvent;
  fields: { name: string; label: string; value: string | number | boolean | null }[];
  read_only: boolean;
}

/** Permisos que habilitan la investigación (igual que el backend). */
export const CU40_PERMISSIONS = ['manage_settings', 'manage_visits', 'validate_visits', 'register_entry_exit'];
