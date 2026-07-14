import {z} from 'zod';

export const searchUsersQuerySchema = z.object({
  q: z.string().trim().toLowerCase().min(2).max(64),
  limit: z.coerce.number().int().positive().max(50).default(10),
});

export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
