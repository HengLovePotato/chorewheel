import type { MemberRole } from '../db/schema.js';
import { forbidden } from '../lib/errors.js';

/** The authenticated member making a request. */
export interface Actor {
  memberId: string;
  householdId: string;
  role: MemberRole;
}

export interface MemberRef {
  id: string;
  displayName: string;
  color: string;
}

export function assertParent(actor: Actor, message = 'Only parents can do that'): void {
  if (actor.role !== 'parent') throw forbidden(message);
}

export const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);
