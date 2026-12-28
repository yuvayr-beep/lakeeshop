import axiosInstance from '@/lib/axios';
import { extractRefreshedTokens } from '@/lib/serviceHealth';

export interface SignInRequest {
  phone: string;
  password: string;
}

export interface SignInResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
}

export interface ForgotPasswordInitiateRequest {
  phone: string;
}

export interface ForgotPasswordInitiateResponse {
  status: string;
  code: string;
  message: string;
}

export interface ForgotPasswordVerifyRequest {
  phone: string;
  otp: string;
  newPassword: string;
  rePassword: string;
}

export interface ForgotPasswordVerifyResponse {
  status: string;
  code: string;
  message: string;
}

// Backend integration: POST /auth/signin
export const signIn = async (data: SignInRequest): Promise<SignInResponse> => {
  const response = await axiosInstance.post<SignInResponse>('/auth/signin', data);
  return response.data;
};

// Backend integration: POST /auth/forgot-password/initiate
export const forgotPasswordInitiate = async (
  data: ForgotPasswordInitiateRequest
): Promise<ForgotPasswordInitiateResponse> => {
  const response = await axiosInstance.post<ForgotPasswordInitiateResponse>(
    '/auth/forgot-password/initiate',
    data
  );
  return response.data;
};

// Backend integration: POST /auth/forgot-password/verify
export const forgotPasswordVerify = async (
  data: ForgotPasswordVerifyRequest
): Promise<ForgotPasswordVerifyResponse> => {
  const response = await axiosInstance.post<ForgotPasswordVerifyResponse>(
    '/auth/forgot-password/verify',
    data
  );
  return response.data;
};

// Backend integration: POST /auth/refresh
export const refresh = async (refreshToken: string): Promise<SignInResponse> => {
  const response = await axiosInstance.post<SignInResponse>(
    '/auth/refresh',
    {},
    {
      headers: {
        Authorization: `Bearer ${refreshToken}`,
      },
    }
  );
  return response.data;
};

export const saveAuthTokens = (tokens: SignInResponse | unknown) => {
  const parsed = extractRefreshedTokens(tokens);
  const raw = (tokens && typeof tokens === 'object' ? tokens : {}) as Partial<SignInResponse>;
  const accessToken = parsed?.accessToken || raw.accessToken;
  const refreshToken = parsed?.refreshToken || raw.refreshToken;
  const expiresIn = parsed?.expiresIn ?? raw.expiresIn;
  const tokenType = parsed?.tokenType || raw.tokenType;

  if (accessToken) {
    localStorage.setItem('accessToken', accessToken);
  }
  if (refreshToken) {
    localStorage.setItem('refreshToken', refreshToken);
  }
  if (expiresIn !== undefined) {
    localStorage.setItem('expiresIn', String(expiresIn));
  }
  if (tokenType) {
    localStorage.setItem('tokenType', tokenType);
  }
  localStorage.removeItem('idle_is_locked');
  localStorage.removeItem('isLocked');
  localStorage.setItem('idle_last_active_time', Date.now().toString());
};

export const clearAuthTokens = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('expiresIn');
  localStorage.removeItem('tokenType');
  localStorage.removeItem('userPhone');
  localStorage.removeItem('userRoleIds');
  localStorage.removeItem('idle_is_locked');
  localStorage.removeItem('isLocked');
  localStorage.removeItem('idle_last_active_time');
};

export const isAuthenticated = (): boolean => {
  if (typeof window === 'undefined') return false;
  return !!localStorage.getItem('accessToken');
};