import { test } from './helpers/auth';
import { expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

test.describe('Manual Exploration - Finding Interaction Issues', () => {
  test('explore login page for issues', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/01-login.png', fullPage: true });

    await page.fill('input[id="login_username"]', 'admin');
    await page.fill('input[id="login_password"]', 'admin123');
    await page.screenshot({ path: 'e2e/screenshots/02-filled-form.png', fullPage: true });

    console.log('Login page console errors:', consoleErrors);
  });

  test('explore dashboard for issues', async ({ page }) => {
    await loginAs(page);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/03-dashboard.png', fullPage: true });

    const layout = await page.locator('.ant-layout').first().boundingBox();
    console.log('Main Layout:', layout);

    const header = await page.locator('.ant-layout-header').first().boundingBox();
    console.log('Header:', header);

    const sider = await page.locator('.ant-layout-sider').first().boundingBox();
    console.log('Sider:', sider);
  });

  test('explore tasks page - create and move task', async ({ page }) => {
    await loginAs(page);
    await page.goto('/tasks');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/04-tasks.png', fullPage: true });

    const addBtn = page.getByRole('button', { name: /Add Task/i });
    if (await addBtn.isVisible()) {
      await addBtn.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'e2e/screenshots/05-add-task-modal.png', fullPage: true });
    }
  });

  test('explore groups page', async ({ page }) => {
    await loginAs(page);
    await page.goto('/groups');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/07-groups.png', fullPage: true });
  });

  test('explore agents page', async ({ page }) => {
    await loginAs(page);
    await page.goto('/agents');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/08-agents.png', fullPage: true });
  });

  test('explore stats page', async ({ page }) => {
    await loginAs(page);
    await page.goto('/stats');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/09-stats.png', fullPage: true });
  });

  test('explore settings page', async ({ page }) => {
    await loginAs(page);
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e/screenshots/10-settings.png', fullPage: true });
  });

  test('test theme toggle', async ({ page }) => {
    await loginAs(page);
    await page.screenshot({ path: 'e2e/screenshots/11-light-mode.png', fullPage: true });
    await page.click('.ant-layout-header span:has(svg)');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'e2e/screenshots/12-dark-mode.png', fullPage: true });
  });

  test('test language switch', async ({ page }) => {
    await loginAs(page);
    await page.screenshot({ path: 'e2e/screenshots/13-english.png', fullPage: true });

    const dropdown = page.locator('.ant-layout-header .ant-dropdown-trigger').first();
    if (await dropdown.isVisible()) {
      await dropdown.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'e2e/screenshots/14-language-dropdown.png', fullPage: true });
    }
  });

  test('test responsive - tablet', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await loginAs(page);
    await page.screenshot({ path: 'e2e/screenshots/16-tablet.png', fullPage: true });
  });

  test('test responsive - mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await loginAs(page);
    await page.screenshot({ path: 'e2e/screenshots/18-mobile-dashboard.png', fullPage: true });
  });
});
