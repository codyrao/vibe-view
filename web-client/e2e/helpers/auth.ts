import { test as base, Page } from '@playwright/test';

/**
 * Extended base with shared fixtures for all E2E tests.
 * Only ONE test extension should exist in the project to avoid conflicts.
 */
export const test = base;

test.beforeEach(async ({ page }) => {
  // Clean language + auth storage so tests start from a known state
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.removeItem('i18Lng');
    localStorage.removeItem('i18nLng');
    localStorage.removeItem('i18nextLng');
    localStorage.removeItem('i18n-storage');
    localStorage.removeItem('auth-storage');
    localStorage.removeItem('auth-token');
  });
  await page.reload();
  await page.waitForLoadState('load');
});

/**
 * Authenticates by calling the login API directly from within the page context,
 * then writing the token to auth-storage. This bypasses the Ant Design Form's
 * synthetic event system which doesn't reliably fire onFinish in headless Edge.
 */
export async function loginAs(page: Page, username = 'admin', password = 'admin123') {
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');

  // Call the login API from inside the page so cookies are set in the browser context
  const result = await page.evaluate(async (creds) => {
    const response = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: creds.username, password: creds.password }),
    });
    if (!response.ok) throw new Error(`Login failed: ${response.status}`);
    const data = await response.json();
    // request.ts wraps as {code, data: {user, token}}; extract token from data.data
    const token = data.data?.token;
    const user = data.data?.user;
    if (!token) throw new Error('No token in login response');

    // Write auth-storage exactly as LoginPage.tsx does
    localStorage.setItem(
      'auth-storage',
      JSON.stringify({ state: { user, token, isAuthenticated: true }, version: 0 })
    );
    return { success: true, token: !!token };
  }, { username, password });

  if (!result.success) throw new Error('loginAs: API call failed');

  // Navigate to dashboard and wait for it to load
  await page.goto('/dashboard');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(300);
}

/* ============================================================
   Shared test utilities used across all E2E spec files.
   These functions are standalone — they only need a Page instance.
   ============================================================ */

/**
 * Navigates to the Agents page and waits for it to load.
 */
export async function goToAgents(page: Page) {
  await page.goto('/agents');
  await page.waitForLoadState('domcontentloaded');
}

/**
 * Navigates to the Tasks page and waits for it to load.
 */
export async function goToTasks(page: Page) {
  await page.goto('/tasks');
  await page.waitForLoadState('domcontentloaded');
}

/**
 * Deletes all agents via the REST API (most reliable in headless context).
 * Must be called AFTER loginAs() so auth-storage is populated.
 * Bypasses the UI entirely to avoid headless rendering issues.
 */
export async function cleanupAgents(page: Page) {
  const result = await page.evaluate(async () => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state?.token : null;
    if (!token) return { error: 'no token' };
    try {
      // List agents
      const listResp = await fetch('/api/v1/agents?_t=' + Date.now(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!listResp.ok) return { error: `list failed: ${listResp.status}` };
      const listData = await listResp.json();
      // Backend returns {agents: [...]} — extract IDs
      // Only delete agents clearly created by E2E tests (strict patterns)
      const agentIds = (listData.agents || [])
        .filter((a: { name?: string; type?: string }) =>
          /^(E2E[\s_-]|First[\s]|Second[\s]|Claude\s*Test|Badge\s*Count)/i.test(a.name || '') ||
          /^(E2E[\s_-])/.test(a.name || '') ||
          /^Claude\s*Code\s*Agent/i.test(a.name || '') ||
          /^Codex\s*Agent/i.test(a.name || '')
        )
        .map((a: { id: number }) => a.id);
      if (agentIds.length === 0) return { deleted: 0, agents: [] };

      // Delete matching agents in parallel
      const results = await Promise.allSettled(
        agentIds.map((id: number) =>
          fetch(`/api/v1/agents/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          })
        )
      );
      const deleted = results.filter(r => r.status === 'fulfilled').length;
      return { deleted, agents: agentIds };
    } catch (e) {
      return { error: String(e) };
    }
  });
  console.log('[cleanupAgents] result:', JSON.stringify(result));

  // Force React to re-fetch by navigating to agents page
  await page.goto('/agents');
  await page.waitForLoadState('domcontentloaded');
  // Wait for table to be ready (rows or empty state)
  await page.waitForFunction(
    () => {
      const rows = document.querySelectorAll('.ant-table-content table tr');
      const empty = document.querySelector('.ant-empty');
      return rows.length > 1 || !!empty;
    },
    { timeout: 8000 }
  ).catch(() => {});
  await page.waitForTimeout(500);
}

/**
 * Waits briefly for an Ant Design success message toast (non-fatal).
 */
export async function waitForSuccess(page: Page, timeout = 5000) {
  await page.waitForSelector('.ant-message-success', { timeout }).catch(() => {});
}
