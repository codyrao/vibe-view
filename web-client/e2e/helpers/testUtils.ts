// NOTE: `test` must ONLY be imported from './auth'.
// This file exports standalone utility functions that accept a Page directly.
import type { Page } from '@playwright/test';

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
 * Opens the Add Agent modal.
 */
export async function openAddAgentModal(page: Page) {
  await page.waitForSelector('button:has-text("Add Agent")', { timeout: 15000 });
  await page.locator('button:has-text("Add Agent")').click();
  await page.waitForSelector('.ant-modal', { state: 'visible' });
  await page.waitForTimeout(300);
}

/**
 * Helper: opens a Select dropdown and picks an option by text.
 * Clicks the trigger to open the dropdown, then clicks the first matching
 * option element directly (more reliable than keyboard nav in headless browsers).
 */
async function pickSelectOption(page: Page, baseSelector: string, optionText: string, nth = 0) {
  const trigger = page.locator(baseSelector).nth(nth);
  await trigger.click();
  await page.waitForSelector('.ant-select-dropdown', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);
  await page.locator('.ant-select-dropdown .ant-select-item').filter({ hasText: new RegExp(optionText, 'i') }).first().click();
  await page.waitForTimeout(300);
}

/**
 * Fills the agent form fields.
 * Pass partial values; undefined fields are skipped.
 */
export async function fillAgentForm(
  page: Page,
  opts: { name?: string; type?: string; groupId?: string; isDefault?: boolean }
) {
  if (opts.name !== undefined) {
    await page.locator('.ant-modal input[placeholder*="name" i]').fill(opts.name);
  }
  if (opts.type !== undefined) {
    await pickSelectOption(page, '.ant-modal .ant-select', opts.type, 0);
  }
  if (opts.groupId !== undefined) {
    await pickSelectOption(page, '.ant-modal .ant-select', opts.groupId, 1);
  }
  if (opts.isDefault !== undefined) {
    const switchEl = page.locator('.ant-modal .ant-switch');
    // setFieldsValue may not have re-rendered yet. Click to guarantee onChange fires.
    // Click only if the switch state doesn't match desired state.
    const isChecked = (await switchEl.getAttribute('class').catch(() => ''))?.includes('ant-switch-checked') ?? false;
    if (isChecked !== opts.isDefault) {
      await switchEl.click();
      await page.waitForTimeout(200);
    }
  }
}

/**
 * Submits the agent modal and waits for it to close and the agents table to refresh.
 */
export async function submitAgentModal(page: Page) {
  await page.locator('.ant-modal button.ant-btn-primary').click();
  await page.waitForSelector('.ant-modal', { state: 'hidden', timeout: 10000 });
  // Wait for the success message which signals fetchAgents was called
  await page.waitForSelector('.ant-message-success', { timeout: 8000 }).catch(() => {});
  // Give React time to update the table
  await page.waitForTimeout(500);
}

/**
 * Opens the Add Task modal on the Tasks page.
 */
export async function openAddTaskModal(page: Page) {
  await page.waitForSelector('button:has-text("Add Task")', { timeout: 15000 });
  await page.locator('button:has-text("Add Task")').click();
  await page.waitForSelector('.ant-modal', { state: 'visible' });
}

/**
 * Fills the task creation form.
 */
export async function fillTaskForm(
  page: Page,
  opts: { title?: string; description?: string; priority?: string }
) {
  if (opts.title !== undefined) {
    await page.locator('.ant-modal input[placeholder*="title" i]').fill(opts.title);
  }
  if (opts.description !== undefined) {
    const ta = page.locator('.ant-modal textarea');
    if (await ta.isVisible()) {
      await ta.fill(opts.description);
    }
  }
  if (opts.priority !== undefined) {
    await pickSelectOption(page, '.ant-modal .ant-select', opts.priority, 0);
  }
}

/**
 * Submits the task modal and waits for it to close and the task card to appear.
 * Uses title-based waiting to avoid race conditions with page navigation.
 */
export async function submitTaskModal(page: Page, titleHint?: string) {
  await page.locator('.ant-modal button.ant-btn-primary').click();
  await page.waitForSelector('.ant-modal', { state: 'hidden', timeout: 10000 });
  // Wait for the new task card to appear (if title hint provided) or for the table to refresh
  if (titleHint) {
    await page.waitForFunction(
      (title) => {
        const cards = document.querySelectorAll('[class*="taskCard"]');
        return [...cards].some(c => c.innerText.includes(title));
      },
      titleHint,
      { timeout: 10000 }
    ).catch(() => {});
  }
  await page.waitForTimeout(500);
}

/**
 * Waits briefly for an Ant Design success message toast (non-fatal).
 */
export async function waitForSuccess(page: Page, timeout = 5000) {
  await page.waitForSelector('.ant-message-success', { timeout }).catch(() => {});
}

/**
 * Creates an agent via the REST API (bypasses the UI form for reliability).
 * Returns the created agent object { id, name }.
 */
export async function createAgentApi(
  page: Page,
  opts: { name: string; type?: string; isDefault?: boolean; groupId?: number }
): Promise<{ id: number; name: string }> {
  const result = await page.evaluate(async (data) => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state?.token : null;
    if (!token) throw new Error('No auth token');
    const response = await fetch('/api/v1/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: data.name,
        type: data.type || 'claude_code',
        group_id: data.groupId || 1,
        is_default: data.isDefault ?? false,
      }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Create agent failed: ${response.status} ${err.error || ''}`);
    }
    const json = await response.json();
    // Backend returns raw agent object {id, name, ...} (no wrapper when using fetch directly)
    console.log('[createAgentApi] Agent created, ID:', json.id, 'Name:', json.name);
    return { id: json.id, name: json.name };
  }, { name: opts.name, type: opts.type, groupId: opts.groupId, isDefault: opts.isDefault });
  return result as { id: number; name: string };
}

/**
 * Waits for the tasks kanban/table to finish loading after a page load or data fetch.
 * Polls the DOM until task cards or empty state are visible.
 * Does NOT use waitForResponse to avoid race conditions with navigation.
 */
export async function waitForTasksReady(page: Page, timeout = 15000) {
  // Poll until task cards appear OR empty state (page was already navigated)
  await page.waitForFunction(
    () => {
      const cards = document.querySelectorAll('[class*="taskCard"]');
      const emptyState = document.querySelector('.ant-empty');
      return cards.length > 0 || !!emptyState;
    },
    { timeout }
  );
  await page.waitForTimeout(300);
  // Also wait for Ant Design loading spinner to disappear if present
  await page.waitForSelector('.ant-spin', { state: 'hidden', timeout: 8000 }).catch(() => {});
}

/**
 * Hovers over a kanban task card to reveal the delete button.
 */
export async function hoverTaskCard(page: Page, title: string) {
  await page.locator('[class*="taskCard"]', { hasText: title }).hover();
}

/**
 * Waits for the agents table to finish loading after a page load or data fetch.
 * Polls the DOM until the table body has at least one row (or empty state).
 * Does NOT use waitForResponse to avoid race conditions with navigation.
 */
export async function waitForTableReady(page: Page, timeout = 15000) {
  // Poll the DOM until table has ROWS (data loaded) OR empty state (no data — not loading)
  // Ant Design Table uses .ant-table-content table (not .ant-table-body)
  await page.waitForFunction(
    () => {
      const rows = document.querySelectorAll('.ant-table-content table tr');
      const emptyState = document.querySelector('.ant-empty');
      return rows.length > 1 || !!emptyState; // >1 = data rows present (rows + header), or empty shown
    },
    { timeout }
  );
  // Give React a moment to finish the render cycle
  await page.waitForTimeout(300);
  // Also wait for Ant Design loading spinner to disappear if present
  await page.waitForSelector('.ant-spin', { state: 'hidden', timeout: 8000 }).catch(() => {});
}

/**
 * Moves a task to a new status via the REST API (bypasses unreliable drag-and-drop in headless browsers).
 */
export async function moveTaskApi(
  page: Page,
  opts: { taskId: number; newStatus: string; agentId?: number; executionMode?: string }
): Promise<void> {
  await page.evaluate(async (data) => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state?.token : null;
    if (!token) throw new Error('No auth token');
    const body: Record<string, unknown> = { status: data.newStatus };
    if (data.agentId) body.agent_id = data.agentId;
    if (data.executionMode) body.execution_mode = data.executionMode;
    const response = await fetch(`/api/v1/tasks/${data.taskId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Move task failed: ${response.status} ${err.error || ''}`);
    }
    console.log('[moveTaskApi] Task moved to', data.newStatus);
  }, { taskId: opts.taskId, newStatus: opts.newStatus, agentId: opts.agentId, executionMode: opts.executionMode });
}

/**
 * Creates a task via the REST API and returns its ID.
 */
export async function createTaskApi(
  page: Page,
  opts: { title: string; description?: string; priority?: string; status?: string }
): Promise<number> {
  const result = await page.evaluate(async (data) => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state?.token : null;
    if (!token) throw new Error('No auth token');
    const response = await fetch('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: data.title,
        description: data.description || '',
        priority: data.priority || 'medium',
        status: data.status || 'todo',
      }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Create task failed: ${response.status} ${err.error || ''}`);
    }
    const json = await response.json();
    return json.task?.id ?? json.data?.id ?? json.id;
  }, { title: opts.title, description: opts.description, priority: opts.priority, status: opts.status });
  return result as number;
}
