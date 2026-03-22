const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleLogs = [];
  page.on('console', msg => consoleLogs.push({ type: msg.type(), text: msg.text() }));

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
  await page.waitForLoadState('networkidle');
  console.log('[OK] Tasks page loaded');

  // Check initial state
  const initialCards = await page.locator('[class*="taskCard"]').count();
  console.log('[INFO] Initial task cards:', initialCards);

  // Create a task
  await page.getByRole('button', { name: /Add Task/i }).click();
  await page.waitForSelector('.ant-modal', { timeout: 5000 });
  await page.fill('input[placeholder*="task title"]', 'E2E Demo Task');
  await page.click('.ant-modal button:has-text("OK")');
  await page.waitForTimeout(3000);

  // Check for success/error messages
  const successMsg = await page.locator('.ant-message-success').first().isVisible().catch(() => false);
  const errorMsg = await page.locator('.ant-message-error').first().isVisible().catch(() => false);
  console.log('[INFO] Success message visible:', successMsg, '| Error message visible:', errorMsg);

  // Check console logs for errors
  const errors = consoleLogs.filter(l => l.type === 'error');
  if (errors.length > 0) {
    console.log('[ERROR] Console errors:', errors.map(e => e.text).slice(0, 5));
  }

  // Reload and check if task persisted
  await page.reload();
  await page.waitForLoadState('networkidle');
  const cardsAfterReload = await page.locator('[class*="taskCard"]').count();
  console.log('[INFO] Task cards after reload:', cardsAfterReload);

  // Check kanban columns
  const columns = await page.locator('[class*="column"]').count();
  console.log('[INFO] Kanban columns:', columns);

  // Try to find task title text anywhere
  const taskTitles = await page.locator('text=E2E Demo Task').count();
  console.log('[INFO] "E2E Demo Task" text found:', taskTitles);

  // Check what elements exist in the kanban area
  const allDivs = await page.locator('[class*="kanban"]').all();
  console.log('[INFO] Kanban-related elements:', allDivs.length);

  // Check for empty state
  const emptyStates = await page.locator('text=No Data').count();
  console.log('[INFO] "No Data" elements:', emptyStates);

  console.log('\n[DONE] Task creation debug complete');
  await browser.close();
})();
