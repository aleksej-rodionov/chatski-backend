import argon2 from 'argon2';

export interface PasswordService {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export const passwordService: PasswordService = {
  hash: password => argon2.hash(password, {type: argon2.argon2id}),
  verify: (hash, password) => argon2.verify(hash, password),
};
