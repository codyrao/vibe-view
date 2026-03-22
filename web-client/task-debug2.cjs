const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleLogs = [];
  const networkErrors = [];
  page.on('console', msg => consoleLogs.push({ type: msg.type(), text: msg.text() }));
  page.on('response', async resp => {
    if (resp.status() >= 400) {
      networkErrors.push({ url: resp.url(), status: resp.status() });
    }
  });

  // 1. Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in, at dashboard');

  // Check what's stored
  const stored = await page.evaluate(() => {
    const authStorage = localStorage.getItem('auth-storage');
    const parsed = authStorage ? JSON.parse(authStorage) : null;
    return {
      hasAuthStorage: !!authStorage,
      hasToken: !!parsed?.state?.token,
      tokenLen: parsed?.state?.token?.length || 0,
      isAuth: parsed?.state?.isAuthenticated
    };
  });
  console.log('[INFO] Stored auth:', JSON.stringify(stored));

  // 2. Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  // Check API calls
  const apiCalls = [];
  // Check fetchTasks response
  const tasksResp = await page.evaluate(() => {
    return fetch('/api/v1/tasks')
      .then(r => r.json())
      .then(d => ({ code: d.code, hasTasks: Array.isArray(d.data?.list), count: d.data?.list?.length || 0 }))
      .catch(e => ({ error: e.message }));
  });
  console.log('[INFO] /tasks API response:', JSON.stringify(tasksResp));

  // Check task creation
  const createResp = await page.evaluate(() => {
    const token = (() => {
      try {
        const raw = localStorage.getItem('auth-storage');
        const p = JSON.parse(raw);
        return p?.state?.token;
      } catch { return null; }
    })();
    return fetch('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ title: 'Playwright Test Task', description: 'Testing' })
    }).then(r => r.json()).then(d => ({ status: 'ok', hasId: !!d.id || !!d.data?.id })).catch(e => ({ error: e.message }));
  });
  console.log('[INFO] Create task response:', JSON.stringify(createResp));

  // Now reload and check tasks
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  const tasksAfterReload = await page.evaluate(() => {
    const token = (() => {
      try {
        const raw = localStorage.getItem('auth-storage');
        const p = JSON.parse(raw);
        return p?.state?.token;
      } catch { return null; }
    })();
    return fetch('/api/v1/tasks')
      .then(r => r.json())
      .then(d => ({ count: d.data?.list?.length || 0, firstTitle: d.data?.list?.[0]?.title }))
      .catch(e => ({ error: e.message }));
  });
  console.log('[INFO] Tasks after reload:', JSON.stringify(tasksAfterReload));

  const taskCards = await page.locator('[class*="taskCard"]').count();
  console.log('[INFO] Task cards on page:', taskCards);

  const noDataCount = await page.locator('text=No Data').count();
  console.log('[INFO] "No Data" states:', noDataCount);

  console.log('\nNetwork errors:', networkErrors.filter(e => e.url.includes('/api/v1')).slice(0, 5));
  console.log('\n[DONE]');
  await browser.close();
})();
