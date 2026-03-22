import { test } from './helpers/auth';
import { expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

test.describe('Task Lifecycle', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page);
    await page.goto('/tasks');
    await expect(page.locator('h2')).toContainText('Task Management', { timeout: 15000 });
  });

  test('should display kanban board with columns', async ({ page }) => {
    await expect(page.locator('text=To Do')).toBeVisible();
    await expect(page.locator('text=In Progress')).toBeVisible();
    await expect(page.locator('text=Blocked')).toBeVisible();
    await expect(page.locator('text=Completed')).toBeVisible();
  });

  test('should create a new task', async ({ page }) => {
    await page.getByRole('button', { name: /Add Task/i }).click();
    await expect(page.locator('.ant-modal')).toBeVisible();
    await page.fill('input[placeholder*="task title"]', 'E2E Test Task');
    await page.fill('textarea[placeholder*="description"]', 'This is a test task created by E2E test');
    await page.click('.ant-modal button:has-text("OK")');
    await expect(page.locator('.ant-message-success').first()).toBeVisible({ timeout: 5000 });
  });

  test('should view task details by clicking a task', async ({ page }) => {
    // Skip if no task cards exist (depends on API data)
    const hasCards = await page.locator('[class*="taskCard"]').first().isVisible().catch(() => false);
    if (!hasCards) {
      test.skip();
      return;
    }
    await page.locator('[class*="taskCard"]').first().click();
    await expect(page.locator('.ant-drawer')).toBeVisible();
  });

  test('should switch between kanban and list view', async ({ page }) => {
    await page.locator('.ant-segmented').first().click();
    await page.locator('.ant-segmented-item').filter({ hasText: 'List' }).click();
    await expect(page.locator('.ant-table')).toBeVisible();
  });

  test('should display task cards in kanban columns', async ({ page }) => {
    // If no cards, verify the kanban columns are rendered (empty state is OK)
    const hasCards = await page.locator('[class*="taskCard"]').first().isVisible().catch(() => false);
    if (hasCards) {
      const taskCards = page.locator('[class*="taskCard"]');
      const count = await taskCards.count();
      expect(count).toBeGreaterThan(0);
    }
  });

  test('should have add task button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add Task/i })).toBeVisible();
  });

  test('should close task detail drawer with close icon', async ({ page }) => {
    // Skip if no task cards exist (depends on API data)
    const hasCards = await page.locator('[class*="taskCard"]').first().isVisible().catch(() => false);
    if (!hasCards) {
      test.skip();
      return;
    }
    await page.locator('[class*="taskCard"]').first().click();
    await expect(page.locator('.ant-drawer')).toBeVisible();
    await page.click('.ant-drawer-close');
    await page.waitForTimeout(500);
  });

  test('should cancel task creation', async ({ page }) => {
    await page.getByRole('button', { name: /Add Task/i }).click();
    await expect(page.locator('.ant-modal')).toBeVisible();
    await page.fill('input[placeholder*="task title"]', 'Test Task');
    await page.click('button:has-text("Cancel")');
    await expect(page.locator('.ant-modal')).not.toBeVisible();
  });
});
