import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Task, TaskAction } from '@/api/types';
import { points, statusLabel } from '@/lib/format';
import { colors, font, radius, space } from '@/theme';
import { Avatar, Button, Card, Pill, TextField } from './ui';

export interface TaskCardProps {
  task: Task;
  today: string;
  viewerId: string;
  isParent: boolean;
  showAssignee?: boolean;
  busy?: boolean;
  onAction: (action: TaskAction | 'reject', note?: string) => void;
}

const statusTone = {
  todo: 'neutral',
  submitted: 'info',
  approved: 'success',
  rejected: 'danger',
  excused: 'neutral',
} as const;

export function TaskCard({
  task,
  today,
  viewerId,
  isParent,
  showAssignee = false,
  busy = false,
  onAction,
}: TaskCardProps) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const open = task.status === 'todo' || task.status === 'rejected';
  const isMine = task.assignee.id === viewerId;
  const due = task.dueOn <= today;
  const finished = task.status === 'approved' || task.status === 'excused';

  return (
    <Card style={[finished && { opacity: 0.7 }, task.overdue && styles.overdue]}>
      <View style={styles.row}>
        {showAssignee ? (
          <Avatar name={task.assignee.displayName} color={task.assignee.color} size={36} />
        ) : null}
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            style={[font.body, styles.title, finished && styles.strike]}
            numberOfLines={2}
            testID="task-title"
          >
            {task.title}
          </Text>
          <View style={styles.meta}>
            {showAssignee ? <Text style={font.small}>{task.assignee.displayName}</Text> : null}
            <Pill label={statusLabel[task.status]} tone={statusTone[task.status]} />
            {task.overdue ? <Pill label="Overdue" tone="warning" /> : null}
            {!task.requiresApproval && open ? <Pill label="No check needed" /> : null}
          </View>
        </View>
        <Pill label={`+${points(task.points)}`} tone="points" />
      </View>

      {task.status === 'rejected' && task.note ? (
        <View style={styles.note}>
          <Text style={{ color: colors.danger, fontWeight: '600' }}>Sent back: {task.note}</Text>
        </View>
      ) : null}

      {!isParent && isMine && open && due ? (
        <Button
          label={task.requiresApproval ? 'I did it!' : 'Done!'}
          variant="success"
          loading={busy}
          onPress={() => onAction('complete')}
          accessibilityLabel={`Mark ${task.title} as done`}
        />
      ) : null}

      {isParent && open && due ? (
        <View style={styles.actions}>
          <Button
            small
            label="Mark done"
            variant="secondary"
            disabled={busy}
            onPress={() => onAction('complete')}
            style={{ flex: 1 }}
            accessibilityLabel={`Mark ${task.title} done for ${task.assignee.displayName}`}
          />
          <Button
            small
            label="Excuse"
            variant="ghost"
            disabled={busy}
            onPress={() => onAction('excuse')}
            accessibilityLabel={`Excuse ${task.assignee.displayName} from ${task.title}`}
          />
        </View>
      ) : null}

      {isParent && task.status === 'submitted' ? (
        rejecting ? (
          <View style={{ gap: space.sm }}>
            <TextField
              label="What needs fixing?"
              value={note}
              onChangeText={setNote}
              placeholder="e.g. The cutlery is still in the basket"
              maxLength={280}
            />
            <View style={styles.actions}>
              <Button small label="Cancel" variant="ghost" onPress={() => setRejecting(false)} />
              <Button
                small
                label="Send back"
                variant="danger"
                disabled={!note.trim() || busy}
                onPress={() => {
                  onAction('reject', note.trim());
                  setRejecting(false);
                  setNote('');
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : (
          <View style={styles.actions}>
            <Button
              small
              label="Approve"
              variant="success"
              loading={busy}
              onPress={() => onAction('approve')}
              style={{ flex: 1 }}
              accessibilityLabel={`Approve ${task.title} for ${task.assignee.displayName}`}
            />
            <Button
              small
              label="Send back"
              variant="secondary"
              disabled={busy}
              onPress={() => setRejecting(true)}
              style={{ flex: 1 }}
            />
          </View>
        )
      ) : null}

      {isParent && task.status === 'excused' ? (
        <Button small label="Undo excuse" variant="ghost" onPress={() => onAction('reopen')} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontWeight: '700', fontSize: 16 },
  strike: { textDecorationLine: 'line-through', color: colors.textMuted },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  note: { backgroundColor: colors.dangerSoft, padding: space.md, borderRadius: radius.md },
  overdue: { borderColor: '#F59E0B' },
});
