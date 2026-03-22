// User types
export interface User {
  id: string;
  username: string;
  email: string;
  avatar?: string;
  role: 'admin' | 'user' | 'guest';
  createdAt: string;
}

// Auth types
export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

// Group types
export interface Group {
  id: string;
  name: string;
  description?: string;
  avatar?: string;
  memberCount: number;
  status: 'active' | 'inactive';
  createdAt: string;
}

// Agent types
export interface Agent {
  id: string;
  name: string;
  groupId: string;
  type: string;
  status: 'running' | 'stopped' | 'error' | 'active' | 'inactive';
  config: Record<string, unknown>;
  workspace?: string;
  namespaceId?: string;
  lastHeartbeat?: string;
  createdAt: string;
  isDefault?: boolean;
  executionMode?: string;
}

// Task types
export interface Task {
  id: string;
  title: string;
  description?: string;
  agentId?: string;
  groupId?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'todo' | 'in_progress' | 'blocked';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  result?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  executionMode?: string;
  agent?: Agent;
}

// Stats types
export interface StatsData {
  totalGroups: number;
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  taskTrend: Array<{ date: string; completed: number; failed: number }>;
  agentDistribution: Array<{ type: string; count: number }>;
}

// API Response types
export interface ApiResponse<T> {
  code: number;
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}
