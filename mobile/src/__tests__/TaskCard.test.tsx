import { render, screen, userEvent } from '@testing-library/react-native';
import type { Task } from '@/api/types';
import { TaskCard } from '@/components/TaskCard';

const base: Task = {
  id: 't1',
  choreId: 'c1',
  title: 'Empty the dishwasher',
  assignee: { id: 'kid', displayName: 'Ivy', color: '#A855F7' },
  dueOn: '2026-12-06',
  points: 10,
  status: 'todo',
  note: '',
  requiresApproval: true,
  overdue: false,
  submittedAt: null,
  reviewedAt: null,
};

const renderCard = (task: Partial<Task>, viewer: { id: string; parent: boolean }) => {
  const onAction = jest.fn();
  return render(
    <TaskCard
      task={{ ...base, ...task }}
      today="2026-12-06"
      viewerId={viewer.id}
      isParent={viewer.parent}
      onAction={onAction}
    />,
  ).then(() => onAction);
};

describe('TaskCard', () => {
  it('lets the assigned child mark it done', async () => {
    const user = userEvent.setup();
    const onAction = await renderCard({}, { id: 'kid', parent: false });
    expect(screen.getByText('+10 pts')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Mark Empty the dishwasher as done' }));
    expect(onAction).toHaveBeenCalledWith('complete');
  });

  it('hides the button from siblings and for future days', async () => {
    await renderCard({}, { id: 'someone-else', parent: false });
    expect(screen.queryByRole('button')).toBeNull();
    await renderCard({ dueOn: '2026-12-07' }, { id: 'kid', parent: false });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the parent’s note when a task was sent back', async () => {
    await renderCard(
      { status: 'rejected', note: 'Cutlery still in the basket' },
      { id: 'kid', parent: false },
    );
    expect(screen.getByText('Sent back: Cutlery still in the basket')).toBeOnTheScreen();
    expect(screen.getByText('Needs another go')).toBeOnTheScreen();
  });

  it('flags overdue tasks', async () => {
    await renderCard({ overdue: true, dueOn: '2026-12-04' }, { id: 'kid', parent: false });
    expect(screen.getByText('Overdue')).toBeOnTheScreen();
  });

  it('lets a parent approve submitted work', async () => {
    const user = userEvent.setup();
    const onAction = await renderCard({ status: 'submitted' }, { id: 'mum', parent: true });
    await user.press(screen.getByRole('button', { name: 'Approve Empty the dishwasher for Ivy' }));
    expect(onAction).toHaveBeenCalledWith('approve');
  });

  it('requires a note before sending work back', async () => {
    const user = userEvent.setup();
    const onAction = await renderCard({ status: 'submitted' }, { id: 'mum', parent: true });
    await user.press(screen.getByRole('button', { name: 'Send back' }));
    const send = screen.getByRole('button', { name: 'Send back' });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('What needs fixing?'), 'Dry the plates');
    await user.press(screen.getByRole('button', { name: 'Send back' }));
    expect(onAction).toHaveBeenCalledWith('reject', 'Dry the plates');
  });
});
