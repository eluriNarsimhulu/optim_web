import { api } from './api';
import type { DashboardStatsResponse } from '../types';

export const dashboardService = {
  async getStats() {
    const { data } = await api.get<DashboardStatsResponse>('/dashboard/stats');
    return data;
  },
};

