const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(async () => {
    const resp = await fetch('/api/v1/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const data = await resp.json();
    localStorage.setItem('auth-storage', JSON.stringify({
      state: { user: data.data.user, token: data.data.token, isAuthenticated: true }, version: 0
    }));
  });

  await page.goto('http://localhost:3000/agents');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500);

  // Count rows before
  const beforeCount = await page.locator('.ant-table-tbody tr').count();
  console.log('Rows before:', beforeCount);

  // Open modal
  await page.waitForSelector('button:has-text("Add Agent")', { timeout: 10000 });
  await page.locator('button:has-text("Add Agent")').click();
  await page.waitForSelector('.ant-modal', { state: 'visible' });
  await page.waitForTimeout(300);

  // Fill name
  const agentName = `Test Agent ${Date.now()}`;
  await page.locator('.ant-modal input[placeholder*="name" i]').fill(agentName);

  // Select type using force:true
  await page.locator('.ant-modal .ant-select').nth(0).click();
  await page.waitForSelector('.ant-select-dropdown', { state: 'visible' });
  await page.waitForTimeout(300);

  const firstOption = page.locator('.ant-select-dropdown [role="option"]').first();
  await firstOption.click({ force: true });
  await page.waitForTimeout(500);

  // Check select value
  const selectVal = await page.locator('.ant-modal .ant-select').nth(0).textContent().catch(() => 'N/A');
  console.log('Type select shows:', selectVal);

  // Submit
  await page.locator('.ant-modal button.ant-btn-primary').click();
  await page.waitForTimeout(3000);

  const modalGone = !(await page.locator('.ant-modal').isVisible().catch(() => false));
  console.log('Modal closed:', modalGone);

  // Reload
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);

  const afterCount = await page.locator('.ant-table-tbody tr').count();
  console.log('Rows after:', afterCount);

  const rows = await page.locator('.ant-table-tbody tr').evaluateAll(r => r.map(row => row.textContent?.trim().substring(0, 80)));
  console.log('Table rows:', JSON.stringify(rows));

  await browser.close();
})().catch(e => console.error('Error:', e.message));
