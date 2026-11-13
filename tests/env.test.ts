import {describe, expect, it} from 'vitest';

import {parseEnv} from '../src/config/env.js';

const baseEnv = {
  DATABASE_URL: 'postgresql://chatski:password@127.0.0.1:5432/chatski',
  JWT_ACCESS_SECRET: 'local-development-secret-change-me',
  PASSWORD_RESET_URL: 'https://chatski.example.com/reset-password',
};

describe('parseEnv', () => {
  it('allows the example JWT secret outside production', () => {
    expect(parseEnv({...baseEnv, NODE_ENV: 'development'}).JWT_ACCESS_SECRET).toBe(
      baseEnv.JWT_ACCESS_SECRET,
    );
  });

  it('rejects the example JWT secret in production', () => {
    expect(() => parseEnv({...baseEnv, NODE_ENV: 'production'})).toThrow(
      'JWT_ACCESS_SECRET: JWT_ACCESS_SECRET must not use the example value in production',
    );
  });

  it('accepts a custom JWT secret in production', () => {
    const secret = 'a-random-production-secret-with-enough-length';

    expect(
      parseEnv({...baseEnv, NODE_ENV: 'production', JWT_ACCESS_SECRET: secret}).JWT_ACCESS_SECRET,
    ).toBe(secret);
  });
});
