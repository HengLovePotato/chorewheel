import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  householdSchema,
  ledgerEntrySchema,
  memberPatchBody,
  memberSchema,
  memberSummarySchema,
  newMemberBody,
  uuidParam,
} from '../schemas.js';
import { toMemberDto } from '../services/household.service.js';
import { errors } from './common.js';

export const householdRoutes: FastifyPluginAsyncZod = async (app) => {
  const svc = app.services.households;

  app.get(
    '/me',
    {
      schema: {
        tags: ['household'],
        summary: 'The signed-in member and their household',
        response: {
          200: z.object({ member: memberSchema, household: householdSchema }),
          ...errors,
        },
      },
    },
    async (request) => {
      const member = await app.services.auth.findMember(request.actor.memberId);
      return { member: toMemberDto(member!), household: await svc.household(request.actor) };
    },
  );

  app.get(
    '/household',
    {
      schema: {
        tags: ['household'],
        summary: 'Household details plus every member with points, streak and progress today',
        response: {
          200: z.object({ household: householdSchema, members: z.array(memberSummarySchema) }),
          ...errors,
        },
      },
    },
    async (request) => ({
      household: await svc.household(request.actor),
      members: await svc.summaries(request.actor),
    }),
  );

  app.post(
    '/members',
    {
      schema: {
        tags: ['household'],
        summary: 'Add a child (with PIN) or another parent (with email and password)',
        body: newMemberBody,
        response: { 201: memberSchema, ...errors },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await svc.addMember(request.actor, request.body)),
  );

  app.patch(
    '/members/:id',
    {
      schema: {
        tags: ['household'],
        summary: 'Rename, recolour, or reset a child’s PIN',
        params: uuidParam,
        body: memberPatchBody,
        response: { 200: memberSchema, ...errors },
      },
    },
    async (request) => svc.updateMember(request.actor, request.params.id, request.body),
  );

  app.delete(
    '/members/:id',
    {
      schema: {
        tags: ['household'],
        summary: 'Remove a member and their history',
        params: uuidParam,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await svc.removeMember(request.actor, request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/members/:id/ledger',
    {
      schema: {
        tags: ['household'],
        summary: 'Points history for a member (children can only see their own)',
        params: uuidParam,
        response: { 200: z.array(ledgerEntrySchema), ...errors },
      },
    },
    async (request) => svc.ledger(request.actor, request.params.id),
  );
};
