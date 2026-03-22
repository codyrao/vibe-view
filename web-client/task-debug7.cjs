const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();

  const responses = {};
  page.on('response', async resp => {
    const url = resp.url();
    if (url.includes('/api/v1/')) {
      try {
        const body = await resp.text();
        responses[url] = { status: resp.status(), body: body.substring(0, 500) };
      } catch {}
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
  await page.waitForTimeout(500);

  // Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(3000);

  console.log('\n=== API Responses ===');
  for (const [url, info] of Object.entries(responses)) {
    console.log(`\n[${info.status}] ${url}`);
    console.log(`Body: ${info.body}`);
  }

  // What React state does the page have?
  const pageState = await page.evaluate(() => {
    const taskCards = document.querySelectorAll('[class*="taskCard"]');
    const columns = document.querySelectorAll('[class*="column"]');
    const noData = document.querySelectorAll('*').length;
    return {
      taskCards: taskCards.length,
      columns: columns.length,
      antEmpty: document.querySelectorAll('.ant-empty').length,
      antCard: document.querySelectorAll('.ant-card').length,
      bodyText: document.body.innerText.substring(0, 400)
    };
  });
  console.log('\n=== Page State ===');
  console.log(JSON.stringify(pageState, null, 2));

  await browser.close();
  console.log('\n[DONE]');
})();
