import type { ApiResponse, Agent } from '@/types';
import { request } from './request';

export const agentApi = {
  getAgents: (_params?: { page?: number; pageSize?: number; groupId?: string; status?: string }) =>
    // request.ts wraps backend {agents: [...]} as {code, data: {list: [...], total, page, pageSize}}
    request<{ code: number; data: { list: Agent[]; total: number } }>('/agents', {
      method: 'GET',
    }),

  getAgent: (id: string) =>
    request<ApiResponse<Agent>>(`/agents/${id}`, {
      method: 'GET',
    }),

  createAgent: (data: Partial<Agent>) =>
    request<ApiResponse<Agent>>('/agents', {
      method: 'POST',
      body: JSON.stringify({
        name: data.name,
        type: data.type,
        config: data.config,
        group_id: data.groupId || 1,
        workspace: data.workspace,
        is_default: data.isDefault,
      }),
    }),

  updateAgent: (id: string, data: Partial<Agent>) =>
    request<ApiResponse<Agent>>(`/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...data,
        is_default: data.isDefault,
        execution_mode: data.executionMode,
      }),
    }),

  deleteAgent: (id: string) =>
    request<ApiResponse<void>>(`/agents/${id}`, {
      method: 'DELETE',
    }),

  startAgent: (id: string) =>
    request<ApiResponse<Agent>>(`/agents/${id}/start`, {
      method: 'POST',
    }),

  stopAgent: (id: string) =>
    request<ApiResponse<Agent>>(`/agents/${id}/stop`, {
      method: 'POST',
    }),

  getAgentLogs: (id: string) =>
    request<ApiResponse<{ logs: string }>>(`/agents/${id}/logs`, {
      method: 'GET',
    }),
};
