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

  // Inject monitor BEFORE navigating to tasks
  await page.addScriptTag({ content: `
    window.__fetchLog = [];
    const _fetch = window.fetch.bind(window);
    window.fetch = function(url, opts) {
      if (String(url).includes('/api/')) {
        window.__fetchLog.push({
          url: String(url),
          method: opts && opts.method || 'GET',
          hasAuth: !!(opts && opts.headers && opts.headers['Authorization']),
          authVal: opts && opts.headers && opts.headers['Authorization'] ? opts.headers['Authorization'].substring(0, 20) + '...' : 'NONE'
        });
      }
      return _fetch(url, opts);
    };
  ` });

  // Check it's active
  const active = await page.evaluate(() => typeof window.__fetchLog !== 'undefined');
  console.log('[INFO] Monitor active:', active);

  // Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(3000);

  // Get the log
  const log = await page.evaluate(() => window.__fetchLog || []);
  console.log('[INFO] Fetch calls:');
  log.forEach(l => {
    console.log(`  ${l.method} ${l.url} - Auth: ${l.authVal}`);
  });

  if (log.length === 0) {
    console.log('[WARN] No fetch calls intercepted - checking if page rendered');
    const h2 = await page.locator('h2').first().textContent().catch(() => 'not found');
    console.log('[INFO] Page h2:', h2);
    const bodySnippet = await page.locator('body').innerHTML().then(h => h.substring(0, 300));
    console.log('[INFO] Body:', bodySnippet);
  }

  await browser.close();
  console.log('[DONE]');
})();
