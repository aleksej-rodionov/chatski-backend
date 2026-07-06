import type {RequestHandler} from 'express';

import type {LoginInput, RegisterInput, ResetPasswordInput} from './auth.schemas.js';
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

export const resendVerification: RequestHandler = async (request, response) => {
  await authService.resendVerification(request.body.email as string);
  response.status(202).send();
};

export const verifyEmail: RequestHandler = async (request, response) => {
  await authService.verifyEmail(request.body.token as string);
  response.status(204).send();
};

export const forgotPassword: RequestHandler = async (request, response) => {
  await authService.forgotPassword(request.body.email as string);
  response.status(202).send();
};

export const resetPassword: RequestHandler = async (request, response) => {
  const {token, newPassword} = request.body as ResetPasswordInput;
  await authService.resetPassword(token, newPassword);
  response.status(204).send();
};
