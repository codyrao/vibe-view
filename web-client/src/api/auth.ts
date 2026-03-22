import type { ApiResponse, AuthResponse, LoginCredentials, User } from '@/types';
import { request } from './request';

export const authApi = {
  login: (credentials: LoginCredentials) => {
    // Backend accepts both email and username fields
    const payload = {
      username: credentials.username,
      password: credentials.password,
    };
    return request<ApiResponse<AuthResponse>>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout: () =>
    request<ApiResponse<void>>('/auth/logout', {
      method: 'POST',
    }),

  getCurrentUser: () =>
    request<ApiResponse<User>>('/users/me', {
      method: 'GET',
    }),

  refreshToken: () =>
    request<ApiResponse<{ token: string }>>('/auth/refresh', {
      method: 'POST',
    }),
};
