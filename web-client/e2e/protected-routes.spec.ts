import { test } from './helpers/auth';
import { expect } from '@playwright/test';

test.describe('Protected Routes', () => {
  test('should redirect to login when accessing protected route without auth', async ({ page }) => {
    // Try to access dashboard directly
    await page.goto('/dashboard');

    // Should redirect to login
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should redirect to login when accessing groups without auth', async ({ page }) => {
    await page.goto('/groups');
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should redirect to login when accessing agents without auth', async ({ page }) => {
    await page.goto('/agents');
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should redirect to login when accessing tasks without auth', async ({ page }) => {
    await page.goto('/tasks');
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should redirect to login when accessing stats without auth', async ({ page }) => {
    await page.goto('/stats');
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should redirect to login when accessing settings without auth', async ({ page }) => {
    await page.goto('/settings');
    await expect(page).toHaveURL(/.*\/login/);
  });

  test('should allow access to login page without auth', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Vibe View Management System');
  });
});
