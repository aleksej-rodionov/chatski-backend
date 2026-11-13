import {randomUUID} from 'node:crypto';

import pino from 'pino';
import {pinoHttp} from 'pino-http';

import {env} from '../../config/env.js';

const developmentTransport =
  env.NODE_ENV === 'development'
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            ignore: 'pid,hostname',
            translateTime: 'SYS:standard',
          },
        },
      }
    : {};

export const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: 'chatski-backend',
    environment: env.NODE_ENV,
  },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body', 'err.body'],
    censor: '[REDACTED]',
  },
  ...developmentTransport,
});

export const httpLogger = pinoHttp({
  logger,
  genReqId(request, response) {
    const requestId = request.headers['x-request-id'];
    const id = typeof requestId === 'string' && requestId.length <= 128 ? requestId : randomUUID();

    response.setHeader('x-request-id', id);
    return id;
  },
  customLogLevel(_request, response, error) {
    if (error || response.statusCode >= 500) {
      return 'error';
    }

    if (response.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },
  serializers: {
    req(request) {
      return {
        id: request.id,
        method: request.method,
        url: request.url,
      };
    },
    res(response) {
      return {statusCode: response.statusCode};
    },
  },
});
