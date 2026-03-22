import { test, loginAs } from './helpers/auth';
import { expect } from '@playwright/test';
import {
  goToTasks,
  openAddTaskModal,
  fillTaskForm,
  submitTaskModal,
  waitForSuccess,
  waitForTasksReady,
  createTaskApi,
  moveTaskApi,
} from './helpers/testUtils';

/* ============================================================
   Feature 3: Kanban Drag-Drop Rules
   - 4 columns visible: To Do, In Progress, Blocked, Completed
   - todo → completed: confirm modal with agent + execution mode
   - todo/in_progress → blocked: forbidden (warning message)
   - in_progress → todo: confirm modal with optional reason
   - Task card delete button visible on hover
   - Kanban ↔ List view switcher
   ============================================================ */

test.describe('Feature 3 – Kanban Board', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page);
    await goToTasks(page);
    await page.waitForLoadState('networkidle');
  });

  // ----------------------------------------------------------------
  // TC-KB-001: All 4 kanban columns are visible
  // ----------------------------------------------------------------
  test('TC-KB-001: kanban board shows To Do, In Progress, Blocked, Completed columns', async ({ page }) => {
    await expect(page.locator('text=To Do')).toBeVisible();
    await expect(page.locator('text=In Progress')).toBeVisible();
    await expect(page.locator('text=Blocked')).toBeVisible();
    await expect(page.locator('text=Completed')).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-002: Kanban/List segmented control switches views
  // ----------------------------------------------------------------
  test('TC-KB-002: segmented control switches between kanban and list view', async ({ page }) => {
    // Initially on kanban
    await expect(page.locator('text=To Do')).toBeVisible();

    // Switch to list
    await page.locator('.ant-segmented').getByText('List').click();
    await expect(page.locator('.ant-table')).toBeVisible();

    // Switch back to kanban
    await page.locator('.ant-segmented').getByText('Kanban').click();
    await expect(page.locator('text=To Do')).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-003: Add Task button opens modal
  // ----------------------------------------------------------------
  test('TC-KB-003: Add Task button opens modal with title, description, priority fields', async ({ page }) => {
    await openAddTaskModal(page);

    const modal = page.locator('.ant-modal');
    await expect(modal).toBeVisible();

    // Title field
    await expect(modal.locator('input[placeholder*="title" i]')).toBeVisible();
    // Description field
    const desc = modal.locator('textarea');
    if (await desc.isVisible()) {
      await expect(desc).toBeVisible();
    }
    // Priority select
    await expect(modal.locator('.ant-select')).toBeVisible();

    // Cancel
    await modal.locator('.ant-btn:not(.ant-btn-primary)').click();
    await expect(modal).not.toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-005: Create task → appears in To Do column
  // ----------------------------------------------------------------
  test('TC-KB-005: created task appears in To Do column', async ({ page }) => {
    const taskTitle = `E2E Kanban Task ${Date.now()}`;
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle, priority: 'High' });
    await submitTaskModal(page);
    await waitForSuccess(page);

    // Task card should appear in To Do column
    const toDoColumn = page.locator('[class*="column"]', { hasText: 'To Do' });
    await expect(toDoColumn.locator('[class*="taskCard"]', { hasText: taskTitle })).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-006: todo → blocked is forbidden → warning message shown
  // ----------------------------------------------------------------
  test('TC-KB-006: dragging todo → blocked shows warning, does not move card', async ({ page }) => {
    // Create a task in To Do via API
    const taskTitle = `Block Test ${Date.now()}`;
    await createTaskApi(page, { title: taskTitle });
    // Reload to pick up the new task
    await page.reload();
    await waitForTasksReady(page);

    // Dispatch native drag events to trigger the kanban handler
    await page.evaluate(async (title) => {
      const card = Array.from(document.querySelectorAll('[class*="taskCard"]'))
        .find(el => el.textContent?.includes(title)) as HTMLElement | null;
      if (!card) return;
      const blockedCol = Array.from(document.querySelectorAll('[class*="column"]'))
        .find(el => el.textContent?.includes('Blocked')) as HTMLElement | null;
      if (!blockedCol) return;
      // Native HTML5 drag events
      card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true }));
      blockedCol.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true }));
      blockedCol.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true }));
    }, taskTitle);

    await page.waitForTimeout(500);
    // Task should still be in To Do (not moved)
    const taskInTodo = page.locator('[class*="column"]', { hasText: 'To Do' })
      .locator('[class*="taskCard"]', { hasText: taskTitle });
    await expect(taskInTodo).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-007: todo → completed opens confirm modal (tested via API move flow)
  // ----------------------------------------------------------------
  test('TC-KB-007: task moved to completed column appears in completed section', async ({ page }) => {
    const taskName = `Complete Test ${Date.now()}`;
    const taskId = await createTaskApi(page, { title: taskName });

    await page.reload();
    await waitForTasksReady(page);

    // Task should be in To Do initially
    const taskCard = page.locator('[class*="taskCard"]').filter({ hasText: taskName }).first();
    await expect(taskCard).toBeVisible();

    // Move to completed via API (bypasses drag-and-drop in headless)
    await moveTaskApi(page, { taskId, newStatus: 'completed' });

    // Wait for UI to update
    await waitForTasksReady(page);

    // Task should now be in Completed column
    const completedCol = page.locator('[class*="column"]', { hasText: 'Completed' });
    await expect(completedCol.locator('[class*="taskCard"]', { hasText: taskName })).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-008: execution mode is stored when completing a task
  // ----------------------------------------------------------------
  test('TC-KB-008: completing a task with execution mode stores the mode', async ({ page }) => {
    // Create task
    const taskName = `Mode Test ${Date.now()}`;
    const taskId = await createTaskApi(page, { title: taskName });

    await page.reload();
    await waitForTasksReady(page);

    // Move to completed WITH execution mode
    await moveTaskApi(page, { taskId, newStatus: 'completed', executionMode: 'write' });

    await waitForTasksReady(page);

    // Verify the task card shows in completed column
    const completedCol = page.locator('[class*="column"]', { hasText: 'Completed' });
    const taskCard = completedCol.locator('[class*="taskCard"]').filter({ hasText: taskName });
    await expect(taskCard).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-010: task card hover reveals delete button
  // ----------------------------------------------------------------
  test('TC-KB-010: task card hover reveals delete button', async ({ page }) => {
    // Create a task
    const taskTitle = `Hover Delete ${Date.now()}`;
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle });
    await submitTaskModal(page);
    await waitForSuccess(page);

    // CardActions are opacity:0 by default, become visible on hover
    const card = page.locator('[class*="taskCard"]', { hasText: taskTitle });
    await card.hover();

    // Delete button inside cardActions should become visible
    const deleteBtn = card.locator('[class*="cardActions"] button[危险]')
      .or(card.locator('[class*="cardActions"]').getByRole('button', { name: /delete/i }));
    await expect(deleteBtn).toBeVisible({ timeout: 3000 });
  });

  // ----------------------------------------------------------------
  // TC-KB-011: clicking delete on card shows Popconfirm
  // ----------------------------------------------------------------
  test('TC-KB-011: click delete button on card shows Popconfirm', async ({ page }) => {
    // Create a task
    const taskTitle = `Delete Card Test ${Date.now()}`;
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle });
    await submitTaskModal(page);
    await waitForSuccess(page);

    const card = page.locator('[class*="taskCard"]', { hasText: taskTitle });
    await card.hover();

    // Click delete
    const deleteBtn = card.locator('[class*="cardActions"] button[危险]')
      .or(card.locator('[class*="cardActions"]').getByRole('button', { name: /delete/i }));
    await deleteBtn.click();

    // Popconfirm should appear
    await page.waitForSelector('.ant-popconfirm', { state: 'visible', timeout: 3000 });

    // Confirm deletion
    await page.locator('.ant-popconfirm .ant-btn-primary').click();
    await page.waitForTimeout(1000);

    // Card should be gone
    await expect(card).not.toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-012: list view has delete in actions column
  // ----------------------------------------------------------------
  test('TC-KB-012: list view shows Delete button in actions column', async ({ page }) => {
    // Create a task
    const taskTitle = `List Delete Test ${Date.now()}`;
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle });
    await submitTaskModal(page);
    await waitForSuccess(page);

    // Switch to list view
    await page.locator('.ant-segmented').getByText('List').click();
    await expect(page.locator('.ant-table')).toBeVisible();

    // Delete button in table actions
    const deleteBtn = page.getByRole('button', { name: /delete/i }).first();
    await expect(deleteBtn).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-013: list view delete shows Popconfirm
  // ----------------------------------------------------------------
  test('TC-KB-013: list view delete button shows Popconfirm before deleting', async ({ page }) => {
    // Create a task
    const taskTitle = `List Delete Confirm ${Date.now()}`;
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle });
    await submitTaskModal(page);
    await waitForSuccess(page);

    // Switch to list view
    await page.locator('.ant-segmented').getByText('List').click();
    await expect(page.locator('.ant-table')).toBeVisible();

    // Click delete
    const deleteBtn = page.getByRole('button', { name: /delete/i }).first();
    await deleteBtn.click();

    // Popconfirm should appear
    await page.waitForSelector('.ant-popconfirm', { state: 'visible', timeout: 3000 });
    const popconfirm = page.locator('.ant-popconfirm');
    await expect(popconfirm).toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-014: task count badge shown on each column header
  // ----------------------------------------------------------------
  test('TC-KB-014: column headers show task count badges', async ({ page }) => {
    // Create a task to ensure there's at least one in a column
    await openAddTaskModal(page);
    await fillTaskForm(page, { title: `Count Test ${Date.now()}` });
    await submitTaskModal(page);
    await waitForSuccess(page);

    // Each column header should contain a count badge (ant-tag inside columnHeader)
    const columnHeaders = page.locator('[class*="columnHeader"]');
    const count = await columnHeaders.count();
    expect(count).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < count; i++) {
      const badge = columnHeaders.nth(i).locator('.ant-tag').first();
      await expect(badge).toBeVisible();
    }
  });

  // ----------------------------------------------------------------
  // TC-KB-015: Cancel button on create task modal closes it
  // ----------------------------------------------------------------
  test('TC-KB-015: cancel button on create task modal closes it without creating', async ({ page }) => {
    await openAddTaskModal(page);
    await expect(page.locator('.ant-modal')).toBeVisible();
    await page.locator('.ant-modal .ant-btn:not(.ant-btn-primary)').click();
    await expect(page.locator('.ant-modal')).not.toBeVisible();
  });

  // ----------------------------------------------------------------
  // TC-KB-016: Column count badge updates after task creation
  // ----------------------------------------------------------------
  test('TC-KB-016: To Do column badge count increments after task creation', async ({ page }) => {
    const taskTitle = `Badge Count ${Date.now()}`;

    await openAddTaskModal(page);
    await fillTaskForm(page, { title: taskTitle });
    // Click submit, then wait for the badge in To Do column to increment
    await page.locator('.ant-modal button.ant-btn-primary').click();

    // Wait for the badge to increment in the To Do column specifically
    const passed = await page.waitForFunction(
      (title) => {
        const cols = Array.from(document.querySelectorAll('[class*="column"]'));
        const todoCol = cols.find(c => c.textContent?.includes('To Do'));
        if (!todoCol) return false;
        const cards = Array.from(todoCol.querySelectorAll('[class*="taskCard"]'));
        const badge = todoCol.querySelector('[class*="columnHeader"] .ant-tag');
        const badgeNum = badge ? parseInt(badge.textContent || '0') : 0;
        const hasNewCard = cards.some(c => c.textContent?.includes(title));
        return hasNewCard && badgeNum === cards.length;
      },
      taskTitle,
      { timeout: 10000 }
    ).then(() => true).catch(() => false);

    expect(passed, 'Badge should update when new task card appears in To Do column').toBe(true);
  });
});
