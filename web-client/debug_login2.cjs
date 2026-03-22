const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  // Create authenticated context via API cookies
  const context = await browser.newContext();
  const page = await context.newPage();

  // Clear storage first
  await page.goto('http://localhost:3000/');
  await page.evaluate(() => {
    localStorage.removeItem('auth-storage');
    localStorage.removeItem('i18nextLng');
  });

  // Login via API and set cookie/token
  const response = await page.request.fetch('http://localhost:3000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    data: { username: 'admin', password: 'admin123' }
  });
  const body = await response.json();
  console.log('Login API status:', response.status());
  console.log('Login response keys:', Object.keys(body));
  console.log('Token present:', !!(body.data && body.data.token));

  // Set localStorage in the context's page
  await page.evaluate((tokenAndUser) => {
    localStorage.setItem('auth-storage', JSON.stringify({
      state: {
        user: tokenAndUser.user,
        token: tokenAndUser.token,
        isAuthenticated: true
      },
      version: 0
    }));
  }, { token: body.data?.token, user: body.data?.user });

  // Verify storage
  const stored = await page.evaluate(() => localStorage.getItem('auth-storage'));
  console.log('auth-storage after set:', stored ? 'written' : 'NULL');

  // Navigate to agents
  await page.goto('http://localhost:3000/agents');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);
  console.log('URL after goto /agents:', page.url());

  const pageText = await page.locator('body').innerText().catch(() => '');
  console.log('Page text (first 300):', pageText.substring(0, 300));

  await browser.close();
})().catch(e => console.error('Error:', e.message));
