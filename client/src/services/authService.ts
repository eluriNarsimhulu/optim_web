import { api } from './api';
import type { User } from '../types';

export const authService = {
  async signup(payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) {
    const { data } = await api.post<{ message: string; email: string }>(
      '/auth/signup',
      payload
    );
    return data;
  },

  async login(payload: { email: string; password: string }) {
    const { data } = await api.post<{ message: string; user: User }>(
      '/auth/login',
      payload
    );
    return data;
  },

  async googleLogin(credential: string) {
    const { data } = await api.post<{ message: string; user: User }>(
      '/auth/google',
      { credential }
    );
    return data;
  },

  async demoLogin() {
    const { data } = await api.post<{ message: string; user: User }>(
      '/auth/demo-login'
    );
    return data;
  },

  async verifyEmail(token: string, email?: string | null) {
    const params = new URLSearchParams({ token });
    if (email) params.set('email', email);
    const { data } = await api.get<{ message: string }>(
      `/auth/verify-email?${params.toString()}`
    );
    return data;
  },

  async resendVerification(email: string) {
    const { data } = await api.post<{ message: string }>(
      '/auth/resend-verification',
      { email }
    );
    return data;
  },

  async forgotPassword(email: string) {
    const { data } = await api.post<{ message: string }>(
      '/auth/forgot-password',
      { email }
    );
    return data;
  },

  async resetPassword(payload: {
    token: string;
    email?: string | null;
    password: string;
    confirmPassword: string;
  }) {
    const { data } = await api.post<{ message: string }>(
      '/auth/reset-password',
      payload
    );
    return data;
  },

  async logout() {
    const { data } = await api.post<{ message: string }>('/auth/logout');
    return data;
  },

  async getMe() {
    const { data } = await api.get<{ user: User }>('/auth/me');
    return data.user;
  },
};

