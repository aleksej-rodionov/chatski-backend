import {z} from 'zod';

const email = z.string().trim().toLowerCase().email().max(320);
const password = z.string().min(12).max(128);

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(32)
  .regex(/^[a-z0-9_]+$/, 'Username may contain only lowercase letters, numbers and underscores');

export const registerSchema = z.object({
  email,
  username: usernameSchema,
  password,
});

export const loginSchema = z.object({email, password});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const emailSchema = z.object({email});

export const actionTokenSchema = z.object({token: z.string().min(1)});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: password,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
