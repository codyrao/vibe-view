import type { ApiResponse, StatsData } from '@/types';
import { request } from './request';

export const statsApi = {
  getStats: () =>
    request<ApiResponse<StatsData>>('/stats/overview', {
      method: 'GET',
    }),

  getTaskTrend: (_params?: { startDate?: string; endDate?: string }) =>
    request<ApiResponse<StatsData['taskTrend']>>('/stats/task-trend', {
      method: 'GET',
    }),

  getAgentDistribution: () =>
    request<ApiResponse<StatsData['agentDistribution']>>('/stats/agent-distribution', {
      method: 'GET',
    }),
};
