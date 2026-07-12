import type {Request} from 'express';

import type {PublicUser} from '../../modules/auth/auth.types.js';

export type AuthenticatedRequest = Request & {
  user: PublicUser;
};
