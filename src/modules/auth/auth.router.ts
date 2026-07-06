import {Router} from 'express';

import {validateBody} from '../../shared/http/validate-body.js';
import {login, logout, refresh, register} from './auth.controller.js';
import {loginSchema, refreshTokenSchema, registerSchema} from './auth.schemas.js';

export const authRouter = Router();

authRouter.post('/register', validateBody(registerSchema), register);
authRouter.post('/login', validateBody(loginSchema), login);
authRouter.post('/refresh', validateBody(refreshTokenSchema), refresh);
authRouter.post('/logout', validateBody(refreshTokenSchema), logout);
