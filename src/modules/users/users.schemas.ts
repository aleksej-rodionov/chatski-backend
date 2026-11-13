import {z} from 'zod';

import {usernameSchema} from '../auth/auth.schemas.js';

const usernameSearchQuery = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(64)
  .regex(
    /^[a-z0-9_]+$/,
    'Username search may contain only lowercase letters, numbers and underscores',
  )
  .transform(value => ({q: value, type: 'username' as const}));

const emailSearchQuery = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(320)
  .transform(value => ({q: value, type: 'email' as const}));

export const searchUsersQuerySchema = z
  .object({
    q: z.union([emailSearchQuery, usernameSearchQuery]),
    limit: z.coerce.number().int().positive().max(50).default(10),
  })
  .transform(({q, limit}) => ({...q, limit}));

export const updateProfileSchema = z.object({
  username: usernameSchema,
});

export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
