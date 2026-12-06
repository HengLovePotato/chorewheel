import { errorResponse } from '../schemas.js';

/** Documented error envelope for every 4xx response. */
export const errors = { '4xx': errorResponse } as const;
