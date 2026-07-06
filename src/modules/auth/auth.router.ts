import {Router} from 'express';

import {validateBody} from '../../shared/http/validate-body.js';
import {
  forgotPassword,
  login,
  logout,
  refresh,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from './auth.controller.js';
import {
  actionTokenSchema,
  emailSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schemas.js';

export const authRouter = Router();

authRouter.post('/register', validateBody(registerSchema), register);
authRouter.post('/login', validateBody(loginSchema), login);
authRouter.post('/refresh', validateBody(refreshTokenSchema), refresh);
authRouter.post('/logout', validateBody(refreshTokenSchema), logout);
authRouter.post('/verify-email', validateBody(actionTokenSchema), verifyEmail);
authRouter.post('/resend-verification', validateBody(emailSchema), resendVerification);
authRouter.post('/forgot-password', validateBody(emailSchema), forgotPassword);
authRouter.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);
