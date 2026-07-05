import type {ErrorRequestHandler} from 'express';

import {AppError} from '../errors/app-error.js';

const INTERNAL_SERVER_ERROR = new AppError(
  500,
  'INTERNAL_SERVER_ERROR',
  'An unexpected error occurred',
);

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    return new AppError(400, 'INVALID_JSON', 'Request body contains invalid JSON');
  }

  return INTERNAL_SERVER_ERROR;
}

export const errorHandler: ErrorRequestHandler = (error, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const appError = normalizeError(error);
  const logContext = {code: appError.code, statusCode: appError.statusCode};

  if (appError.statusCode >= 500) {
    request.log.error({err: error, ...logContext}, 'Request failed');
  } else {
    request.log.warn(logContext, 'Request rejected');
  }

  response.status(appError.statusCode).json({
    error: {
      code: appError.code,
      message: appError.message,
      requestId: request.id,
    },
  });
};
