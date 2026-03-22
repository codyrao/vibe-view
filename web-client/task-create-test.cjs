const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');

  // Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(2000);

  const countBefore = await page.evaluate(() => document.querySelectorAll('[class*="taskCard"]').length);
  console.log(`[INFO] Tasks before: ${countBefore}`);

  // Open "Add Task" modal
  const addBtn = await page.locator('button:has-text("Add Task")').first();
  await addBtn.click();
  await page.waitForTimeout(500);

  // Fill form (no id on fields, use placeholder)
  await page.fill('input[placeholder*="title"], input[id*="title"]', 'New Playwright Task').catch(() => {
    return page.locator('input').first().fill('New Playwright Task');
  });
  await page.locator('textarea').first().fill('Created by Playwright test');
  await page.click('.ant-modal-footer button:has-text("OK")');
  await page.waitForTimeout(3000);

  const countAfter = await page.evaluate(() => document.querySelectorAll('[class*="taskCard"]').length);
  console.log(`[INFO] Tasks after: ${countAfter}`);

  const lastCard = await page.evaluate(() => {
    const cards = document.querySelectorAll('[class*="taskCard"]');
    const last = cards[cards.length - 1];
    return last ? last.textContent.substring(0, 100) : 'none';
  });
  console.log(`[INFO] Last card: ${lastCard}`);

  // Check for errors
  const errors = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.ant-alert-error')).map(el => el.textContent)
  );
  if (errors.length > 0) console.log(`[ERROR] ${errors.join(', ')}`);
  else console.log('[OK] No errors');

  await browser.close();
  console.log('[DONE]');
})();
