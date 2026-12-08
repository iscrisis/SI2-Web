export type PetStatus = 'PENDING' | 'OBSERVED' | 'APPROVED' | 'REJECTED';
export type Species = 'DOG' | 'CAT' | 'BIRD' | 'OTHER';
export type DocStatus = 'PENDING' | 'APPROVED' | 'OBSERVED';
export type PetAction =
  | 'edit' | 'upload_document' | 'review' | 'request_correction' | 'approve' | 'reject' | 'transfer' | 'deactivate' | 'link';

export interface Choice<T = string> { value: T; label: string; }
export interface Person { id: number; name: string; }
export interface Requirement {
  id: number; name: string; description: string; species: Species | ''; species_label: string; is_active: boolean;
}

export interface PetOptions {
  permissions: { manage: boolean; security: boolean; resident: boolean };
  species: Choice<Species>[];
  statuses: Choice<PetStatus>[];
  requirements: Requirement[];
  units: { id: number; code: string }[];
  residents: (Person & { unit_ids: number[] })[];
  limits: { max_file_mb: number; extensions: string[] };
}

export interface PetSummary {
  id: number; code: string; name: string; species: Species; species_label: string; breed: string; features: string;
  status: PetStatus; status_label: string; is_active: boolean;
  unit: { id: number; code: string }; resident: Person;
  deactivated_at: string | null; created_at: string; updated_at: string;
}

export interface PetDocument {
  id: number; requirement_id: number | null; type: string; name: string; size: number; sha256: string;
  status: DocStatus; status_label: string; is_current: boolean; review_note: string;
  reviewed_by: Person | null; reviewed_at: string | null; uploaded_by: Person | null; uploaded_at: string;
}

export interface HistoryEntry {
  id: number; action: string; action_label: string; description: string; actor: Person | null; occurred_at: string;
  from_status: string | null; to_status: string | null;
}

export interface PetLink {
  id: number; kind: 'INFRACTION' | 'INCIDENT'; code: string; title: string; status_label: string; note: string;
  linked_by: Person | null; linked_at: string;
}

export interface PetDetail extends PetSummary {
  review_note: string; reviewed_by: Person | null; reviewed_at: string | null; deactivation_reason: string;
  created_by: Person | null; allowed_actions: PetAction[];
  history: HistoryEntry[]; observations: HistoryEntry[];
  documents: PetDocument[];
  requirements: { id: number; name: string; description: string; document_id: number | null; status: DocStatus | 'MISSING' }[];
  links: PetLink[];
}

export interface PetSummaryCounts {
  by_status: Record<PetStatus, number>; active: number; inactive: number; documents_pending: number;
}

export interface LinkOptions {
  infraction_cases: { id: number; code: string; title: string; status_label: string }[];
  incidents: { id: number; code: string; title: string; status_label: string }[];
}

export interface PetQuery {
  status?: PetStatus | 'INACTIVE' | ''; species?: Species | ''; unit_id?: number | null; search?: string;
}

export interface NewPet {
  unit_id: number; resident_id?: number; name: string; species: Species; breed: string; features: string;
}

export const STATUS_ICON: Record<PetStatus | 'INACTIVE', string> = {
  PENDING: 'clock', OBSERVED: 'alert-triangle', APPROVED: 'check-circle', REJECTED: 'x-circle', INACTIVE: 'ban',
};

export const DOC_ICON: Record<DocStatus | 'MISSING', string> = {
  MISSING: 'upload', PENDING: 'clock', APPROVED: 'check-circle', OBSERVED: 'alert-triangle',
};
