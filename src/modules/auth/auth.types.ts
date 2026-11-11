export type AuthUser = {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  emailVerified: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

export type PublicUser = Omit<AuthUser, 'passwordHash' | 'tokenVersion'>;

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
};

export type AuthResponse = TokenPair & {user: PublicUser};
export type RegistrationResponse = {user: PublicUser};
