const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();

  const networkCalls = [];
  // Listen to ALL requests going through
  page.on('request', req => {
    const url = req.url();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      networkCalls.push({ url, method: req.method(), headers: req.headers() });
    }
  });
  page.on('response', async resp => {
    const url = resp.url();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      const status = resp.status();
      if (status >= 400 || url.includes('/api/')) {
        console.log(`  [RESP] ${status} ${url}`);
      }
    }
  });

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');

  // Check localStorage token
  const lsToken = await page.evaluate(() => {
    const raw = localStorage.getItem('auth-storage');
    if (!raw) return 'NO auth-storage';
    const p = JSON.parse(raw);
    return p?.state?.token ? 'TOKEN FOUND: ' + p.state.token.substring(0, 30) + '...' : 'NO TOKEN in state';
  });
  console.log('[INFO] localStorage:', lsToken);

  // Now navigate to tasks
  const beforeCount = networkCalls.length;
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(3000);

  const apiCalls = networkCalls.filter(c => {
    const u = c.url.toLowerCase();
    return u.includes('/api/') || u.includes('localhost:8080') || u.includes('localhost:3000/api');
  });

  console.log(`[INFO] All network calls (${apiCalls.length}):`);
  apiCalls.forEach(c => {
    const auth = c.headers?.authorization || 'NONE';
    console.log(`  ${c.method} ${c.url} | Auth: ${auth ? 'YES (' + auth.substring(0, 20) + ')' : 'NONE'}`);
  });

  if (apiCalls.length === 0) {
    console.log('[WARN] No API calls seen');
    console.log('[INFO] All requests:', networkCalls.slice(0, 10).map(c => c.method + ' ' + c.url));
  }

  // Also check what the page rendered
  const pageState = await page.evaluate(() => {
    const h2 = document.querySelector('h2');
    const spinner = document.querySelector('[class*="spin"]');
    const taskCards = document.querySelectorAll('[class*="taskCard"]');
    return {
      h2: h2?.textContent,
      hasSpinner: !!spinner,
      taskCards: taskCards.length,
      bodySnippet: document.body.innerHTML.substring(0, 500)
    };
  });
  console.log('[INFO] Page state:', JSON.stringify(pageState));

  await browser.close();
  console.log('[DONE]');
})();
