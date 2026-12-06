export type Role = 'parent' | 'child';
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type Recurrence = 'once' | 'daily' | 'weekly';
export type TaskStatus = 'todo' | 'submitted' | 'approved' | 'rejected' | 'excused';
export type RedemptionStatus = 'requested' | 'approved' | 'declined' | 'cancelled';
export type TaskAction = 'complete' | 'approve' | 'excuse' | 'reopen';

export interface MemberRef {
  id: string;
  displayName: string;
  color: string;
}

export interface Member extends MemberRef {
  role: Role;
  email: string | null;
  createdAt: string;
}

export interface MemberSummary extends Member {
  balance: number;
  available: number;
  streak: { current: number; best: number };
  today: { done: number; total: number };
}

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  today: string;
}

export interface AuthResponse {
  token: string;
  member: Member;
  household: Household;
}

export interface Chore {
  id: string;
  title: string;
  description: string;
  points: number;
  recurrence: Recurrence;
  weekdays: Weekday[];
  startDate: string;
  requiresApproval: boolean;
  assignees: MemberRef[];
  createdAt: string;
}

export interface ChoreInput {
  title: string;
  description?: string;
  points: number;
  recurrence: Recurrence;
  weekdays?: Weekday[];
  startDate?: string;
  requiresApproval?: boolean;
  assigneeIds: string[];
}

export interface Task {
  id: string;
  choreId: string;
  title: string;
  assignee: MemberRef;
  dueOn: string;
  points: number;
  status: TaskStatus;
  note: string;
  requiresApproval: boolean;
  overdue: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface Reward {
  id: string;
  title: string;
  description: string;
  cost: number;
  createdAt: string;
}

export interface Redemption {
  id: string;
  reward: { id: string; title: string };
  member: MemberRef;
  cost: number;
  status: RedemptionStatus;
  requestedAt: string;
  decidedAt: string | null;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  reason: string;
  createdAt: string;
}
