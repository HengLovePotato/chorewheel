import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { RedemptionAction } from '../domain/workflow.js';
import {
  redemptionSchema,
  redemptionStatusEnum,
  rewardBody,
  rewardPatchBody,
  rewardSchema,
  uuidParam,
} from '../schemas.js';
import { errors } from './common.js';

const decisions: Record<RedemptionAction, string> = {
  approve: 'Approve a reward request and deduct the points (parents only)',
  decline: 'Decline a reward request; reserved points are released (parents only)',
  cancel: 'Withdraw your own pending request',
};

export const rewardRoutes: FastifyPluginAsyncZod = async (app) => {
  const svc = app.services.rewards;

  app.get(
    '/rewards',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Reward shop, cheapest first',
        response: { 200: z.array(rewardSchema), ...errors },
      },
    },
    async (request) => svc.list(request.actor),
  );

  app.post(
    '/rewards',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Add a reward (parents only)',
        body: rewardBody,
        response: { 201: rewardSchema, ...errors },
      },
    },
    async (request, reply) => reply.status(201).send(await svc.create(request.actor, request.body)),
  );

  app.patch(
    '/rewards/:id',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Edit a reward (parents only)',
        params: uuidParam,
        body: rewardPatchBody,
        response: { 200: rewardSchema, ...errors },
      },
    },
    async (request) => svc.update(request.actor, request.params.id, request.body),
  );

  app.delete(
    '/rewards/:id',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Retire a reward (parents only)',
        params: uuidParam,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await svc.archive(request.actor, request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/rewards/:id/redeem',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Ask to spend points on a reward (children only); points are reserved',
        params: uuidParam,
        response: { 201: redemptionSchema, ...errors },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await svc.redeem(request.actor, request.params.id)),
  );

  app.get(
    '/redemptions',
    {
      schema: {
        tags: ['rewards'],
        summary: 'Reward requests, newest first. Children only see their own.',
        querystring: z.object({ status: redemptionStatusEnum.optional() }),
        response: { 200: z.array(redemptionSchema), ...errors },
      },
    },
    async (request) => svc.listRedemptions(request.actor, request.query.status),
  );

  for (const action of Object.keys(decisions) as RedemptionAction[]) {
    app.post(
      `/redemptions/:id/${action}`,
      {
        schema: {
          tags: ['rewards'],
          summary: decisions[action],
          params: uuidParam,
          response: { 200: redemptionSchema, ...errors },
        },
      },
      async (request) => svc.decide(request.actor, request.params.id, action),
    );
  }
};
