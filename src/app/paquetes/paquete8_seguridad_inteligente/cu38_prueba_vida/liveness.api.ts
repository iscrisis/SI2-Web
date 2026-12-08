import { Injectable, inject } from '@angular/core';

import { ApiClient } from '../../../core/api/api-client.service';
import { API_ENDPOINTS } from '../../../core/api/api-endpoints';
import { LivenessChallenge, LivenessOptions } from './liveness.models';

/** El análisis facial en el servidor puede tardar varios segundos en CPU. */
const VERIFY_TIMEOUT_MS = 60000;

@Injectable({ providedIn: 'root' })
export class LivenessApi {
  private readonly api = inject(ApiClient);
  private readonly urls = API_ENDPOINTS.securityIntelligence;

  options() {
    return this.api.get<LivenessOptions>(this.urls.livenessOptions);
  }

  history() {
    return this.api.get<{ results: LivenessChallenge[] }>(this.urls.livenessChallenges);
  }

  start(residentId: number) {
    return this.api.post<{ resident_id: number }, LivenessChallenge>(this.urls.livenessChallenges, { resident_id: residentId });
  }

  verify(id: number, nonce: string, frames: string[]) {
    return this.api.post<{ nonce: string; frames: string[] }, LivenessChallenge>(
      this.urls.livenessVerify(id), { nonce, frames }, undefined, VERIFY_TIMEOUT_MS,
    );
  }

  review(id: number, humanConfirmed: boolean) {
    return this.api.post<{ human_confirmed: boolean }, LivenessChallenge>(this.urls.livenessReview(id), {
      human_confirmed: humanConfirmed,
    });
  }
}
