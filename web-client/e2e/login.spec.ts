import { test } from './helpers/auth';
import { expect } from '@playwright/test';

test.describe('Login Page', () => {
  test('should display login page', async ({ page }) => {
    await page.goto('/login');

    await expect(page.locator('h1')).toContainText('Vibe View');
    await expect(page.locator('input[placeholder="Username"]')).toBeVisible();
    await expect(page.locator('input[placeholder="Password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('should show validation errors for empty form', async ({ page }) => {
    await page.goto('/login');

    await page.click('button[type="submit"]');

    await expect(page.locator('text=Please input your username!')).toBeVisible();
    await expect(page.locator('text=Please input your password!')).toBeVisible();
  });

  test('should toggle password visibility', async ({ page }) => {
    await page.goto('/login');

    const passwordInput = page.locator('input[placeholder="Password"]');
    await expect(passwordInput).toBeVisible();

    const toggleButton = page.locator('.ant-input-password-icon');
    await toggleButton.click();
  });

  test('should have remember me checkbox', async ({ page }) => {
    await page.goto('/login');

    const rememberCheckbox = page.locator('input[type="checkbox"]');
    await expect(rememberCheckbox).toBeVisible();
    await expect(page.locator('text=Remember Me')).toBeVisible();
  });

  test('should have DingTalk login button', async ({ page }) => {
    await page.goto('/login');

    const dingtalkButton = page.locator('button:has-text("DingTalk Login")');
    await expect(dingtalkButton).toBeVisible();
  });

  test('should login successfully with valid credentials', async ({ page }) => {
    await page.goto('/login');

    await page.fill('input[placeholder="Username"]', 'admin');
    await page.fill('input[placeholder="Password"]', 'admin123');

    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 10000 });
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
