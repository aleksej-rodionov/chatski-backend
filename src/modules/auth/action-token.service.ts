import {createHash, randomBytes} from 'node:crypto';

export type ActionTokenData = {
  value: string;
  hash: string;
  expiresAt: Date;
};

export interface ActionTokenService {
  create(ttlMilliseconds: number): ActionTokenData;
  hash(token: string): string;
}

export class CryptoActionTokenService implements ActionTokenService {
  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  create(ttlMilliseconds: number): ActionTokenData {
    const value = randomBytes(32).toString('base64url');

    return {
      value,
      hash: this.hash(value),
      expiresAt: new Date(Date.now() + ttlMilliseconds),
    };
  }
}

export const actionTokenService = new CryptoActionTokenService();
