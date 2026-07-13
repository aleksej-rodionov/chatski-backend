import type {NextFunction, Request, Response} from 'express';
import {describe, expect, it, vi} from 'vitest';
import {z} from 'zod';

import type {ValidatedQueryRequest} from '../src/shared/http/validated-query-request.js';
import {validateQuery} from '../src/shared/http/validate-query.js';

describe('validateQuery', () => {
  it('stores parsed query separately from Express req.query', () => {
    const middleware = validateQuery(
      z.object({
        limit: z.coerce.number().int().positive().default(50),
      }),
    );
    const request = {} as Request;
    Object.defineProperty(request, 'query', {
      get: () => ({limit: '10'}),
    });
    const response = {} as Response;
    const next = vi.fn() as NextFunction;

    middleware(request, response, next);

    expect((request as ValidatedQueryRequest<{limit: number}>).validatedQuery).toEqual({
      limit: 10,
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('passes validation errors to next', () => {
    const middleware = validateQuery(z.object({limit: z.coerce.number().int().positive()}));
    const request = {query: {limit: '0'}} as Request;
    const response = {} as Response;
    const next = vi.fn() as NextFunction;

    middleware(request, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({statusCode: 400, code: 'VALIDATION_ERROR'}),
    );
    expect((request as ValidatedQueryRequest<unknown>).validatedQuery).toBeUndefined();
  });
});
