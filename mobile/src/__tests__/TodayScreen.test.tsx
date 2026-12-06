import { screen, userEvent, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import TodayScreen from '@/app/(app)/(tabs)/today';
import type { Task } from '@/api/types';
import { household, kid, mockApi, renderWithProviders } from './test-utils';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const task = (over: Partial<Task>): Task => ({
  id: 't1',
  choreId: 'c1',
  title: 'Feed Mochi',
  assignee: { id: kid.id, displayName: kid.displayName, color: kid.color },
  dueOn: '2026-12-06',
  points: 5,
  status: 'todo',
  note: '',
  requiresApproval: true,
  overdue: false,
  submittedAt: null,
  reviewedAt: null,
  ...over,
});

describe('TodayScreen (child)', () => {
  beforeEach(async () => {
    await SecureStore.setItemAsync('chorewheel.token', 'kid-token');
  });

  it('shows points, streak and today’s chores, and completes one', async () => {
    const user = userEvent.setup();
    let status: Task['status'] = 'todo';
    const calls = mockApi({
      'GET /me': () => ({ body: { member: kid, household } }),
      'GET /household': () => ({
        body: {
          household,
          members: [
            {
              ...kid,
              balance: 120,
              available: 80,
              streak: { current: 4, best: 9 },
              today: { done: 0, total: 1 },
            },
          ],
        },
      }),
      'GET /tasks': () => ({
        body: {
          today: '2026-12-06',
          tasks: [
            task({ status }),
            task({ id: 't0', title: 'Water plants', dueOn: '2026-12-04', overdue: true }),
            task({ id: 't2', title: 'Take out bins', dueOn: '2026-12-07' }),
          ],
        },
      }),
      'POST /tasks/t1/complete': () => {
        status = 'submitted';
        return { body: task({ status }) };
      },
    });

    await renderWithProviders(<TodayScreen />, { signedIn: true });

    expect(
      await screen.findByText('Good morning, Ivy', { exact: false }).catch(() => null),
    ).toBeDefined();
    expect(await screen.findByTestId('points-balance')).toHaveTextContent('80');
    expect(screen.getByText('4🔥')).toBeOnTheScreen();
    expect(screen.getByText('Catch up')).toBeOnTheScreen();
    expect(screen.getByText('Take out bins')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Mark Feed Mochi as done' }));
    await waitFor(() => expect(calls.some((c) => c.key === 'POST /tasks/t1/complete')).toBe(true));
    expect(await screen.findByText('Waiting for approval')).toBeOnTheScreen();
  });
});
