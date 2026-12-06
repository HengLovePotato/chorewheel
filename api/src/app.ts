import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.js';
import type { Database } from './db/client.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { choreRoutes } from './routes/chores.js';
import { healthRoutes } from './routes/health.js';
import { householdRoutes } from './routes/household.js';
import { rewardRoutes } from './routes/rewards.js';
import { taskRoutes } from './routes/tasks.js';
import { AuthService } from './services/auth.service.js';
import { ChoreService } from './services/chore.service.js';
import { HouseholdService } from './services/household.service.js';
import { RewardService } from './services/reward.service.js';
import { TaskService } from './services/task.service.js';
import type { Actor } from './services/types.js';

export interface Services {
  auth: AuthService;
  households: HouseholdService;
  chores: ChoreService;
  tasks: TaskService;
  rewards: RewardService;
}

export interface JwtClaims {
  sub: string;
  hid: string;
  role: Actor['role'];
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtClaims;
    user: JwtClaims;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    services: Services;
    db: Database;
    authenticate: (request: FastifyRequest) => Promise<void>;
    issueToken: (claims: JwtClaims) => string;
  }
  interface FastifyRequest {
    actor: Actor;
  }
}

export interface BuildOptions {
  config: Pick<Config, 'JWT_SECRET' | 'JWT_TTL' | 'CORS_ORIGINS' | 'LOG_LEVEL' | 'NODE_ENV'>;
  db: Database;
  /** Max sign-in attempts per IP per minute. */
  authRateLimit?: number;
}

export async function buildApp({
  config,
  db,
  authRateLimit = 10,
}: BuildOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      config.LOG_LEVEL === 'silent'
        ? false
        : {
            level: config.LOG_LEVEL,
            redact: ['req.headers.authorization', 'body.password', 'body.pin'],
          },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const services: Services = {
    auth: new AuthService(db),
    households: new HouseholdService(db),
    chores: new ChoreService(db),
    tasks: new TaskService(db),
    rewards: new RewardService(db),
  };
  app.decorate('services', services);
  app.decorate('db', db);

  await app.register(cors, {
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(rateLimit, { global: false });
  await app.register(jwt, {
    secret: config.JWT_SECRET,
    sign: { expiresIn: config.JWT_TTL },
  });

  app.decorate('issueToken', (claims: JwtClaims) => app.jwt.sign(claims));
  app.decorateRequest('actor', null as unknown as Actor);
  app.decorate('authenticate', async (request) => {
    try {
      await request.jwtVerify();
    } catch {
      throw new AppError('unauthorized', 'Sign in to continue');
    }
    // Re-check the member on every request so removed members lose access at once.
    const member = await services.auth.findMember(request.user.sub);
    if (!member || member.householdId !== request.user.hid) {
      throw new AppError('unauthorized', 'Sign in to continue');
    }
    request.actor = { memberId: member.id, householdId: member.householdId, role: member.role };
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Chorewheel API',
        version: '0.1.0',
        description:
          'Households, rotating chores, approvals, points and rewards. All endpoints except ' +
          '/healthz and /api/v1/auth/* need a Bearer token.',
        license: { name: 'MIT', url: 'https://opensource.org/licenses/MIT' },
      },
      servers: [{ url: 'http://localhost:4000', description: 'Local development' }],
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
      security: [{ bearerAuth: [] }],
      tags: [
        { name: 'auth', description: 'Sign up and sign in' },
        { name: 'household', description: 'Family members, points and streaks' },
        { name: 'chores', description: 'Chore definitions and rotations' },
        { name: 'tasks', description: 'Daily chore instances and their review workflow' },
        { name: 'rewards', description: 'Reward shop and requests' },
        { name: 'system', description: 'Health checks' },
      ],
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  if (config.NODE_ENV !== 'production') {
    await app.register(swaggerUi, { routePrefix: '/docs' });
  }

  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, fields: error.fields },
      });
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      const fields: Record<string, string> = {};
      for (const issue of error.validation) {
        const key = issue.instancePath.replace(/^\//, '').replaceAll('/', '.') || 'body';
        fields[key] ??= issue.message ?? 'Invalid value';
      }
      return reply.status(400).send({
        error: { code: 'validation_failed', message: 'Some fields need attention', fields },
      });
    }
    if (error.statusCode === 429) {
      return reply.status(429).send({
        error: { code: 'rate_limited', message: 'Too many attempts. Try again in a minute.' },
      });
    }
    const pgError = error as { cause?: { code?: string }; code?: string };
    const pgCode = pgError.cause?.code ?? pgError.code;
    if (pgCode === '23505') {
      return reply
        .status(409)
        .send({ error: { code: 'conflict', message: 'That name or value is already taken' } });
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply
        .status(error.statusCode)
        .send({ error: { code: 'bad_request', message: error.message } });
    }
    request.log.error({ err: error }, 'Unhandled error');
    return reply
      .status(500)
      .send({ error: { code: 'internal', message: 'Something went wrong on our side' } });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send({
      error: { code: 'not_found', message: `No route for ${request.method} ${request.url}` },
    }),
  );

  await app.register(healthRoutes);
  await app.register(
    async (api) => {
      await api.register(authRoutes, { prefix: '/auth', rateLimit: authRateLimit });
      await api.register(async (secured) => {
        secured.addHook('onRequest', secured.authenticate);
        await secured.register(householdRoutes);
        await secured.register(choreRoutes, { prefix: '/chores' });
        await secured.register(taskRoutes);
        await secured.register(rewardRoutes);
      });
    },
    { prefix: '/api/v1' },
  );

  return app;
}
