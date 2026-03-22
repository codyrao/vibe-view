const { chromium } = require('playwright');

(async () => {
  const BASE = 'http://localhost:3000';
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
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
  console.log('[INFO] URL after login page load:', page.url());

  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');

  // Intercept the form submit
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);

  console.log('[INFO] URL after submit:', page.url());

  // Check localStorage
  const ls = await page.evaluate(() => {
    const raw = localStorage.getItem('auth-storage');
    if (!raw) return 'NO auth-storage';
    const p = JSON.parse(raw);
    return p?.state?.token ? 'TOKEN: ' + p.state.token.substring(0, 20) + '...' : 'NO TOKEN';
  });
  console.log('[INFO] localStorage:', ls);

  // API responses
  console.log('\n=== API Responses ===');
  for (const [path, info] of Object.entries(responses)) {
    const err = info.status >= 400 ? '[ERROR]' : '[OK]';
    console.log(`${err} ${info.status} ${path}`);
  }

  await browser.close();
  console.log('[DONE]');
})();
