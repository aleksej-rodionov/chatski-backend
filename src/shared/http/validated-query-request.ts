import type {Request} from 'express';

export type ValidatedQueryRequest<TQuery> = Request & {
  validatedQuery: TQuery;
};
