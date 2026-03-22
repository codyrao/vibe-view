import type { ApiResponse, Group } from '@/types';
import { request } from './request';

export const groupApi = {
  getGroups: (_params?: { page?: number; pageSize?: number; keyword?: string }) =>
    request<ApiResponse<{ list: Group[]; total: number }>>('/groups', {
      method: 'GET',
    }),

  getGroup: (id: string) =>
    request<ApiResponse<Group>>(`/groups/${id}`, {
      method: 'GET',
    }),

  createGroup: (data: Partial<Group>) =>
    request<ApiResponse<Group>>('/groups', {
      method: 'POST',
      body: JSON.stringify({ name: data.name, description: data.description }),
    }),

  updateGroup: (id: string, data: Partial<Group>) =>
    request<ApiResponse<Group>>(`/groups/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name: data.name, description: data.description }),
    }),

  deleteGroup: (id: string) =>
    request<ApiResponse<void>>(`/groups/${id}`, {
      method: 'DELETE',
    }),
};
