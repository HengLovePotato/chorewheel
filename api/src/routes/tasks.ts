import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { TaskAction } from '../domain/workflow.js';
import {
  isoDate,
  redemptionSchema,
  rejectBody,
  taskQuery,
  taskSchema,
  uuidParam,
} from '../schemas.js';
import { assertParent } from '../services/types.js';
import { errors } from './common.js';

const actionSummaries: Record<Exclude<TaskAction, 'reject'>, string> = {
  complete:
    'Mark a task done. Goes to review, or straight to approved when the chore needs no approval or a parent does it',
  approve: 'Approve a submitted task and credit its points (parents only)',
  excuse: 'Excuse a task so it does not count against streaks (parents only)',
  reopen: 'Undo an excuse (parents only)',
};

export const taskRoutes: FastifyPluginAsyncZod = async (app) => {
  const svc = app.services.tasks;

  app.get(
    '/tasks',
    {
      schema: {
        tags: ['tasks'],
        summary: 'Tasks due in a date range (max 62 days). Children only see their own.',
        querystring: taskQuery,
        response: { 200: z.object({ today: isoDate, tasks: z.array(taskSchema) }), ...errors },
      },
    },
    async (request) => svc.list(request.actor, request.query),
  );

  for (const action of Object.keys(actionSummaries) as Array<keyof typeof actionSummaries>) {
    app.post(
      `/tasks/:id/${action}`,
      {
        schema: {
          tags: ['tasks'],
          summary: actionSummaries[action],
          params: uuidParam,
          response: { 200: taskSchema, ...errors },
        },
      },
      async (request) => svc.act(request.actor, request.params.id, action),
    );
  }

  app.post(
    '/tasks/:id/reject',
    {
      schema: {
        tags: ['tasks'],
        summary: 'Send a submitted task back with a note (parents only)',
        params: uuidParam,
        body: rejectBody,
        response: { 200: taskSchema, ...errors },
      },
    },
    async (request) => svc.act(request.actor, request.params.id, 'reject', request.body.note),
  );

  app.get(
    '/approvals',
    {
      schema: {
        tags: ['tasks'],
        summary: 'Everything waiting for a parent: submitted tasks and reward requests',
        response: {
          200: z.object({ tasks: z.array(taskSchema), redemptions: z.array(redemptionSchema) }),
          ...errors,
        },
      },
    },
    async (request) => {
      assertParent(request.actor, 'Only parents review approvals');
      const [tasks, redemptions] = await Promise.all([
        svc.pendingReview(request.actor),
        app.services.rewards.listRedemptions(request.actor, 'requested'),
      ]);
      return { tasks, redemptions };
    },
  );
};
