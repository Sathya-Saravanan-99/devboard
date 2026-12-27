export interface User { id: string; name: string; email: string }
export interface Project { id: string; name: string; description?: string | null; _count?: { tasks: number } }
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export interface Task {
  id: string; title: string; description?: string | null;
  status: TaskStatus; priority: 'LOW' | 'MEDIUM' | 'HIGH'; projectId: string;
}

const TOKEN_KEY = 'devboard-token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: User }>('/api/auth/me'),
  projects: () => request<{ data: Project[] }>('/api/projects'),
  createProject: (name: string) =>
    request<{ data: Project }>('/api/projects', { method: 'POST', body: JSON.stringify({ name }) }),
  tasks: (projectId: string) =>
    request<{ data: Task[] }>(`/api/tasks?projectId=${projectId}&pageSize=100`),
  createTask: (title: string, projectId: string) =>
    request<{ data: Task }>('/api/tasks', { method: 'POST', body: JSON.stringify({ title, projectId }) }),
  updateTaskStatus: (id: string, status: TaskStatus) =>
    request<{ data: Task }>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteTask: (id: string) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
};
