import { test, expect } from '@playwright/test';

test.describe('API Integration', () => {
  // Helper to login and get token (backend wraps as {data: {user, token}})
  async function loginAndGetToken(request: any) {
    const loginRes = await request.post('http://localhost:8080/api/v1/auth/login', {
      data: { username: 'admin', password: 'admin123' },
    });
    const body = await loginRes.json();
    return body.data?.token;
  }

  test('should fetch tasks from API', async ({ request }) => {
    const token = await loginAndGetToken(request);
    const tasksRes = await request.get('http://localhost:8080/api/v1/tasks', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(tasksRes.ok()).toBeTruthy();
  });

  test('should fetch groups from API', async ({ request }) => {
    const token = await loginAndGetToken(request);
    const groupsRes = await request.get('http://localhost:8080/api/v1/groups', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(groupsRes.ok()).toBeTruthy();
  });

  test('should fetch agents from API', async ({ request }) => {
    const token = await loginAndGetToken(request);
    const agentsRes = await request.get('http://localhost:8080/api/v1/agents', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(agentsRes.ok()).toBeTruthy();
  });

  test('should fetch stats from API', async ({ request }) => {
    const token = await loginAndGetToken(request);
    const statsRes = await request.get('http://localhost:8080/api/v1/stats/user/1', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(statsRes.ok()).toBeTruthy();
  });
});
