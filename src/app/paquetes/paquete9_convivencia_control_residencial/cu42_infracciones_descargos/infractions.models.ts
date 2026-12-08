/** CU42 — contratos de la API de infracciones y descargos (paquete 9). */

export type CaseStatus = 'REPORTED' | 'VERIFIED' | 'NOTIFIED' | 'IN_REVIEW' | 'RESOLVED' | 'ARCHIVED';
export type Outcome = 'CONFIRMED' | 'NOT_CONFIRMED';
export type CaseAction =
  | 'edit' | 'add_evidence' | 'request_info' | 'verify' | 'notify' | 'start_review' | 'defend' | 'resolve' | 'archive';

export interface Ref { id: number; name: string }

export interface InfractionOptions {
  permissions: { report: boolean; manage: boolean; resolve: boolean; resident: boolean };
  statuses: { value: CaseStatus; label: string }[];
  outcomes: { value: Outcome; label: string }[];
  rules_summary: string;
  units: { id: number; code: string }[];
  residents: (Ref & { unit_ids: number[] })[];
  vehicles: { id: number; plate: string; unit_id: number }[];
  limits: { max_file_mb: number; extensions: string[] };
}

export interface CaseSummary {
  id: number;
  code: string;
  status: CaseStatus;
  status_label: string;
  occurred_at: string;
  reason: string;
  unit: { id: number; code: string };
  resident: Ref | null;
  vehicle: { id: number; plate: string } | null;
  reported_by: Ref;
  info_request: string;
  defense_deadline: string | null;
  outcome: Outcome | '';
  outcome_label: string;
  evidence_count: number | null;
  defense_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface Evidence {
  id: number; kind: 'REPORT' | 'DEFENSE'; kind_label: string; name: string; size: number; sha256: string;
  uploaded_by: Ref; uploaded_at: string; defense_id: number | null;
}

export interface Defense { id: number; statement: string; author: Ref; submitted_at: string; resident: Ref }

export interface TimelineEvent {
  id: number; action: string; action_label: string; description: string; actor: Ref | null; occurred_at: string;
  from_status: CaseStatus | null; to_status: CaseStatus | null;
}

export interface CaseDetail extends CaseSummary {
  description: string;
  rule_reference: string;
  verification_notes: string;
  resolution: string;
  measures: string;
  decided_by: Ref | null;
  decided_at: string | null;
  evidences: Evidence[];
  defenses: Defense[];
  timeline: TimelineEvent[];
  allowed_actions: CaseAction[];
}

export interface CaseList { results: CaseSummary[]; counts: Record<CaseStatus, number> }

export interface NewCase {
  occurred_at: string; reason: string; description: string; unit_id: number;
  resident_id: number | null; vehicle_id: number | null;
}

export const CU42_PERMISSIONS = [
  'manage_residents', 'manage_settings', 'capture_security_evidence', 'register_entry_exit', 'validate_visits', 'view_own_data',
];

export const STATUS_ICON: Record<CaseStatus, string> = {
  REPORTED: 'file-text', VERIFIED: 'check', NOTIFIED: 'bell', IN_REVIEW: 'eye', RESOLVED: 'check-circle', ARCHIVED: 'inbox',
};

export const STATUS_FLOW: CaseStatus[] = ['REPORTED', 'VERIFIED', 'NOTIFIED', 'IN_REVIEW', 'RESOLVED'];
