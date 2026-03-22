const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const networkCalls = [];
  page.on('request', req => {
    if (req.url().includes('/api/v1/')) {
      networkCalls.push({ url: req.url(), method: req.method(), headers: req.headers() });
    }
  });
  page.on('response', async resp => {
    if (resp.url().includes('/api/v1/')) {
      networkCalls.push({ url: resp.url(), status: resp.status(), _response: 'intercepted' });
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

  // Wait a moment for any async operations
  await page.waitForTimeout(1000);

  // Check what's in localStorage
  const lsCheck = await page.evaluate(() => {
    const raw = localStorage.getItem('auth-storage');
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      rawLen: (raw || '').length,
      token: parsed?.state?.token?.substring(0, 30) + '...',
      isAuth: parsed?.state?.isAuthenticated
    };
  });
  console.log('[INFO] localStorage:', lsCheck);

  // Now check what getStoredToken returns
  const tokenCheck = await page.evaluate(() => {
    // This mimics the getStoredToken function
    try {
      const raw = localStorage.getItem('auth-storage');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.state?.token) return 'FOUND: ' + parsed.state.token.substring(0, 20) + '...';
      }
    } catch (e) {}
    return 'NOT FOUND';
  });
  console.log('[INFO] getStoredToken result:', tokenCheck);

  // Now navigate to tasks and intercept the actual request
  const beforeNavigate = [...networkCalls.length];
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(1000);

  // Check the API call made
  const apiCall = networkCalls.filter(c => c.url.includes('/api/v1/tasks') && c.method === 'GET');
  if (apiCall.length > 0) {
    console.log('[INFO] /tasks GET request headers:', JSON.stringify(apiCall[0].headers).substring(0, 300));
  } else {
    console.log('[INFO] No /tasks GET request made (or was blocked)');
  }

  const errorResp = networkCalls.filter(c => c.url.includes('/api/v1/tasks') && c.status);
  if (errorResp.length > 0) {
    console.log('[INFO] /tasks response status:', errorResp[0].status);
  }

  console.log('\n[DONE]');
  await browser.close();
})();
