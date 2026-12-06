import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { choreBody, chorePatchBody, choreSchema, uuidParam } from '../schemas.js';
import { errors } from './common.js';

export const choreRoutes: FastifyPluginAsyncZod = async (app) => {
  const svc = app.services.chores;

  app.get(
    '/chores',
    {
      schema: {
        tags: ['chores'],
        summary: 'List active chores with their rotation',
        response: { 200: z.array(choreSchema), ...errors },
      },
    },
    async (request) => svc.list(request.actor),
  );

  app.post(
    '/chores',
    {
      schema: {
        tags: ['chores'],
        summary: 'Create a chore (parents only)',
        body: choreBody,
        response: { 201: choreSchema, ...errors },
      },
    },
    async (request, reply) => reply.status(201).send(await svc.create(request.actor, request.body)),
  );

  app.get(
    '/chores/:id',
    {
      schema: {
        tags: ['chores'],
        summary: 'Get one chore',
        params: uuidParam,
        response: { 200: choreSchema, ...errors },
      },
    },
    async (request) => svc.get(request.actor, request.params.id),
  );

  app.patch(
    '/chores/:id',
    {
      schema: {
        tags: ['chores'],
        summary: 'Edit a chore; untouched upcoming tasks are re-planned (parents only)',
        params: uuidParam,
        body: chorePatchBody,
        response: { 200: choreSchema, ...errors },
      },
    },
    async (request) => svc.update(request.actor, request.params.id, request.body),
  );

  app.delete(
    '/chores/:id',
    {
      schema: {
        tags: ['chores'],
        summary: 'Archive a chore, keeping its history (parents only)',
        params: uuidParam,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await svc.archive(request.actor, request.params.id);
      return reply.status(204).send(null);
    },
  );
};
