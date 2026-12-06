import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  AuthResponse,
  Chore,
  ChoreInput,
  Household,
  LedgerEntry,
  Member,
  MemberSummary,
  Redemption,
  Reward,
  Task,
  TaskAction,
} from './types';

export const keys = {
  household: ['household'] as const,
  tasks: (from: string, to: string) => ['tasks', from, to] as const,
  chores: ['chores'] as const,
  chore: (id: string) => ['chores', id] as const,
  rewards: ['rewards'] as const,
  redemptions: ['redemptions'] as const,
  approvals: ['approvals'] as const,
  ledger: (id: string) => ['ledger', id] as const,
};

// ---------- auth ----------
export const useLogin = () =>
  useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api.post<AuthResponse>('/auth/login', body),
  });

export const useKidLogin = () =>
  useMutation({
    mutationFn: (body: { inviteCode: string; displayName: string; pin: string }) =>
      api.post<AuthResponse>('/auth/kid-login', body),
  });

export const useSignup = () =>
  useMutation({
    mutationFn: (body: {
      householdName: string;
      displayName: string;
      email: string;
      password: string;
      timezone?: string;
    }) => api.post<AuthResponse>('/auth/signup', body),
  });

// ---------- queries ----------
export const useHousehold = () =>
  useQuery({
    queryKey: keys.household,
    queryFn: () => api.get<{ household: Household; members: MemberSummary[] }>('/household'),
  });

export const useTasks = (from: string | undefined, to: string | undefined) =>
  useQuery({
    queryKey: keys.tasks(from ?? '', to ?? ''),
    queryFn: () => api.get<{ today: string; tasks: Task[] }>('/tasks', { from, to }),
    enabled: Boolean(from && to),
  });

export const useChores = () =>
  useQuery({ queryKey: keys.chores, queryFn: () => api.get<Chore[]>('/chores') });

export const useChore = (id: string | undefined) =>
  useQuery({
    queryKey: keys.chore(id ?? ''),
    queryFn: () => api.get<Chore>(`/chores/${id}`),
    enabled: Boolean(id),
  });

export const useRewards = () =>
  useQuery({ queryKey: keys.rewards, queryFn: () => api.get<Reward[]>('/rewards') });

export const useRedemptions = () =>
  useQuery({ queryKey: keys.redemptions, queryFn: () => api.get<Redemption[]>('/redemptions') });

export const useApprovals = (enabled = true) =>
  useQuery({
    queryKey: keys.approvals,
    queryFn: () => api.get<{ tasks: Task[]; redemptions: Redemption[] }>('/approvals'),
    enabled,
  });

export const useLedger = (memberId: string | undefined) =>
  useQuery({
    queryKey: keys.ledger(memberId ?? ''),
    queryFn: () => api.get<LedgerEntry[]>(`/members/${memberId}/ledger`),
    enabled: Boolean(memberId),
  });

// ---------- mutations ----------
/** Most writes change points, progress or queues, so refresh everything that shows them. */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['household', 'tasks', 'approvals', 'redemptions', 'ledger', 'chores', 'rewards'].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

export function useTaskAction() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: ({
      id,
      action,
      note,
    }: {
      id: string;
      action: TaskAction | 'reject';
      note?: string;
    }) => api.post<Task>(`/tasks/${id}/${action}`, action === 'reject' ? { note } : undefined),
    onSuccess: refresh,
  });
}

export function useSaveChore(id?: string) {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (input: ChoreInput) =>
      id ? api.patch<Chore>(`/chores/${id}`, input) : api.post<Chore>('/chores', input),
    onSuccess: refresh,
  });
}

export function useDeleteChore() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/chores/${id}`),
    onSuccess: refresh,
  });
}

export function useSaveReward() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (input: { title: string; description?: string; cost: number }) =>
      api.post<Reward>('/rewards', input),
    onSuccess: refresh,
  });
}

export function useDeleteReward() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/rewards/${id}`),
    onSuccess: refresh,
  });
}

export function useRedeem() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (rewardId: string) => api.post<Redemption>(`/rewards/${rewardId}/redeem`),
    onSuccess: refresh,
  });
}

export function useDecideRedemption() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'decline' | 'cancel' }) =>
      api.post<Redemption>(`/redemptions/${id}/${action}`),
    onSuccess: refresh,
  });
}

export function useAddMember() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (input: { displayName: string; pin: string; color: string }) =>
      api.post<Member>('/members', { role: 'child', ...input }),
    onSuccess: refresh,
  });
}

export function useRemoveMember() {
  const refresh = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/members/${id}`),
    onSuccess: refresh,
  });
}
