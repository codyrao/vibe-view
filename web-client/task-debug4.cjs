const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');
  await page.waitForTimeout(500);

  // Inject a monitor to intercept the actual fetch call in the page
  await page.evaluate(() => {
    const origFetch = window.fetch.bind(window);
    window.__fetchCalls = [];
    window.fetch = async (url, opts) => {
      const resp = await origFetch(url, opts);
      if (typeof url === 'string' && url.includes('/api/v1/')) {
        window.__fetchCalls.push({
          url: typeof url === 'string' ? url : String(url),
          method: opts?.method || 'GET',
          authHeader: opts?.headers?.Authorization?.substring(0, 30),
          status: resp.status
        });
      }
      return resp;
    };
  });

  // Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(2000);

  // Check what fetch calls were made
  const fetchCalls = await page.evaluate(() => window.__fetchCalls || []);
  console.log('[INFO] Fetch calls made:');
  fetchCalls.forEach(c => {
    console.log(`  ${c.method} ${c.url} - Auth: ${c.authHeader || 'MISSING'} - Status: ${c.status}`);
  });

  await browser.close();
  console.log('[DONE]');
})();
