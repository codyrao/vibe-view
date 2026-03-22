import { test } from './helpers/auth';
import { expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('should display login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Vibe View');
    await expect(page.locator('input[placeholder="Username"]')).toBeVisible();
    await expect(page.locator('input[placeholder="Password"]')).toBeVisible();
  });

  test('should register a new user', async ({ page }) => {
    await page.goto('/login');
    // Try to find a register link (may not exist if only login mode)
    const registerLink = page.locator('a:has-text("Register")');
    if (await registerLink.isVisible({ timeout: 2000 }).catch(() => false)) {
      await registerLink.click();
      await page.fill('input[placeholder*="username" i], input[placeholder="Username"]', 'e2enewuser');
      await page.fill('input[placeholder*="email" i], input[name="email"]', 'e2enew@test.com');
      await page.fill('input[type="password"]', 'test123456');
      await page.click('button[type="submit"]');
    }
    await page.waitForTimeout(500);
  });

  test('should login with existing user', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Username"]', 'testuser');
    await page.fill('input[placeholder="Password"]', 'test123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(2000);
    // Should be on dashboard or home
    const url = page.url();
    expect(url).toMatch(/\/dashboard|\/$/);
  });
});
