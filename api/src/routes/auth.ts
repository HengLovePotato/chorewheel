import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Member } from '../db/schema.js';
import { authResponse, kidLoginBody, loginBody, signupBody } from '../schemas.js';
import { toMemberDto } from '../services/household.service.js';
import { errors } from './common.js';

export const authRoutes: FastifyPluginAsyncZod<{ rateLimit: number }> = async (app, opts) => {
  const limited = { rateLimit: { max: opts.rateLimit, timeWindow: '1 minute' } };

  async function session(member: Member) {
    const actor = { memberId: member.id, householdId: member.householdId, role: member.role };
    const token = app.issueToken({ sub: member.id, hid: member.householdId, role: member.role });
    return {
      token,
      member: toMemberDto(member),
      household: await app.services.households.household(actor),
    };
  }

  app.post(
    '/signup',
    {
      config: limited,
      schema: {
        tags: ['auth'],
        summary: 'Create a household and its first parent account',
        security: [],
        body: signupBody,
        response: { 201: authResponse, ...errors },
      },
    },
    async (request, reply) => {
      const { member } = await app.services.auth.signup(request.body);
      return reply.status(201).send(await session(member));
    },
  );

  app.post(
    '/login',
    {
      config: limited,
      schema: {
        tags: ['auth'],
        summary: 'Parent sign-in with email and password',
        security: [],
        body: loginBody,
        response: { 200: authResponse, ...errors },
      },
    },
    async (request) => {
      const member = await app.services.auth.login(request.body.email, request.body.password);
      return session(member);
    },
  );

  app.post(
    '/kid-login',
    {
      config: limited,
      schema: {
        tags: ['auth'],
        summary: 'Child sign-in with the family code, their name and a 4-digit PIN',
        security: [],
        body: kidLoginBody,
        response: { 200: authResponse, ...errors },
      },
    },
    async (request) => {
      const { inviteCode, displayName, pin } = request.body;
      const member = await app.services.auth.kidLogin(inviteCode, displayName, pin);
      return session(member);
    },
  );
};
