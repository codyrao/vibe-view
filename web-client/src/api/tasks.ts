import type { ApiResponse, Task } from '@/types';
import { request } from './request';

export const taskApi = {
  getTasks: (_params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    priority?: string;
    agentId?: string;
    groupId?: string;
  }) =>
    request<ApiResponse<{ list: Task[]; total: number }>>('/tasks', {
      method: 'GET',
    }),

  getTask: (id: string) =>
    request<ApiResponse<Task>>(`/tasks/${id}`, {
      method: 'GET',
    }),

  createTask: (data: Partial<Task>) =>
    request<ApiResponse<Task>>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateTask: (id: string, data: Partial<Task>) =>
    request<ApiResponse<Task>>(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...data,
        execution_mode: data.executionMode,
      }),
    }),

  deleteTask: (id: string) =>
    request<ApiResponse<void>>(`/tasks/${id}`, {
      method: 'DELETE',
    }),

  executeTask: (id: string) =>
    request<ApiResponse<Task>>(`/tasks/${id}/execute`, {
      method: 'POST',
    }),

  cancelTask: (id: string) =>
    request<ApiResponse<Task>>(`/tasks/${id}/cancel`, {
      method: 'POST',
    }),

  getTaskResult: (id: string) =>
    request<ApiResponse<{ result: string; logs: string }>>(`/tasks/${id}/result`, {
      method: 'GET',
    }),
};
