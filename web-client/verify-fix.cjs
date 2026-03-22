const { chromium } = require('playwright');

(async () => {
  const BASE = 'http://localhost:3000';
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();

  const responses = {};
  page.on('response', async resp => {
    const url = resp.url();
    if (url.includes('/api/v1/')) {
      try {
        const body = await resp.text();
        responses[url.split('/api/v1')[1]] = { status: resp.status(), body: body.substring(0, 300) };
      } catch {}
    }
  });

  // Login
  await page.goto(`${BASE}/login`);
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');

  // Tasks page
  await page.goto(`${BASE}/tasks`);
  await page.waitForTimeout(2000);

  const taskCards = await page.evaluate(() => document.querySelectorAll('[class*="taskCard"]').length);
  console.log(`[INFO] Task cards: ${taskCards}`);

  // Click a task to open drawer
  if (taskCards > 0) {
    await page.locator('[class*="taskCard"]').first().click();
    await page.waitForTimeout(500);
    const drawerOpen = await page.locator('.ant-drawer-open').count();
    console.log(`[INFO] Drawer opened: ${drawerOpen > 0}`);

    // Check mode switcher
    const segmented = await page.locator('.ant-segmented').count();
    console.log(`[INFO] Mode switcher visible: ${segmented > 0}`);

    // Switch to terminal (force click to bypass overlay)
    await page.locator('.ant-segmented-item').nth(0).click({ force: true });
    await page.waitForTimeout(300);
    const termEl = await page.locator('[class*="xterm"]').count();
    console.log(`[INFO] Terminal visible: ${termEl > 0}`);

    // Close
    await page.locator('.ant-drawer-close').click({ force: true });
    await page.waitForTimeout(300);
    console.log(`[INFO] Drawer closed: ${await page.locator('.ant-drawer-open').count() === 0}`);
  }

  // Check API responses
  console.log('\n=== API Responses ===');
  for (const [path, info] of Object.entries(responses)) {
    const err = info.status >= 400 ? '[ERROR] ' : '[OK] ';
    console.log(`${err} ${info.status} ${path}`);
  }

  await browser.close();
  console.log('[DONE]');
})();
