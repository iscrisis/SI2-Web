/** CU38 — contratos de la API de prueba de vida activa básica (paquete 8). */

export type Direction = 'CENTER' | 'LEFT' | 'RIGHT';
export type ChallengeStatus = 'PENDING' | 'PASSED' | 'FAILED' | 'UNAVAILABLE';
export type IdentityResult = 'MATCH' | 'REVIEW' | 'NO_MATCH';

export interface LivenessOptions {
  residents: { id: number; name: string }[];
  engine: { available: boolean; model: string; version: string };
  ttl_seconds: number;
  min_frames: number;
  max_frames: number;
  notice: string;
}

export interface LivenessChallenge {
  id: number;
  nonce?: string;
  resident: { id: number; name: string };
  operator: { id: number; name: string };
  sequence: Direction[];
  instructions: string[];
  created_at: string;
  expires_at: string;
  completed_at: string | null;
  status: ChallengeStatus;
  status_label: string;
  reason: string;
  reason_message: string;
  frame_count: number;
  metrics: { directions?: string[]; turn_ratios?: number[]; identity_similarity?: number };
  identity: {
    verification_id: number;
    result: IdentityResult;
    result_label: string;
    similarity: number | null;
    threshold: number | null;
    human_confirmed: boolean | null;
    requires_operator: boolean;
  } | null;
}

export const CU38_PERMISSIONS = ['manage_settings', 'validate_visits', 'register_entry_exit'];
