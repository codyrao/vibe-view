import { test } from './helpers/auth';
import { expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page);
    await expect(page).toHaveURL(/.*\/dashboard/);
  });

  test('should navigate using URL', async ({ page }) => {
    await page.goto('/groups');
    await expect(page).toHaveURL(/.*\/groups/);
  });

  test('should logout successfully', async ({ page }) => {
    await page.click('.ant-avatar');
    await page.waitForSelector('.ant-dropdown-menu', { state: 'visible' });
    await page.click('.ant-dropdown-menu-item:has-text("Logout")');
    await expect(page).toHaveURL(/.*\/login/);
  });
});
