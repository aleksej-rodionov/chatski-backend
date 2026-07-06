import type {RequestHandler} from 'express';

import type {LoginInput, RegisterInput} from './auth.schemas.js';
import {authService} from './auth.service.js';

export const register: RequestHandler = async (request, response) => {
  const result = await authService.register(request.body as RegisterInput);
  response.status(201).json(result);
};

export const login: RequestHandler = async (request, response) => {
  const result = await authService.login(request.body as LoginInput);
  response.json(result);
};

export const refresh: RequestHandler = async (request, response) => {
  const result = await authService.refresh(request.body.refreshToken as string);
  response.json(result);
};

export const logout: RequestHandler = async (request, response) => {
  await authService.logout(request.body.refreshToken as string);
  response.status(204).send();
};
