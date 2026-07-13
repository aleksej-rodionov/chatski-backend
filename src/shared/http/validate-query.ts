import type {RequestHandler} from 'express';
import type {ZodType} from 'zod';

import {AppError} from '../errors/app-error.js';

export function validateQuery(schema: ZodType): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse(request.query);

    if (!result.success) {
      next(
        new AppError(400, 'VALIDATION_ERROR', result.error.issues[0]?.message ?? 'Invalid request'),
      );
      return;
    }

    request.query = result.data as typeof request.query;
    next();
  };
}
