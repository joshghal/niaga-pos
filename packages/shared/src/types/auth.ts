import { UserRole } from '../constants/enums';

export interface LoginRequest {
  uid: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    uid: string;
    fullName: string;
    role: UserRole;
  };
}

export interface JwtPayload {
  sub: string;
  uid: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}
