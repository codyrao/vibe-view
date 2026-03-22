const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  // Capture console
  const logs = [];
  page.on('console', msg => {
    if (msg.type() === 'error') logs.push(`[ERROR] ${msg.text()}`);
  });

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(async () => {
    const resp = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const data = await resp.json();
    localStorage.setItem('auth-storage', JSON.stringify({
      state: { user: data.data.user, token: data.data.token, isAuthenticated: true },
      version: 0
    }));
  });

  // Go to agents
  await page.goto('http://localhost:3000/agents');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);

  // Count rows before
  const beforeCount = await page.locator('.ant-table-tbody tr').count();
  console.log('Rows before:', beforeCount);

  // Click Add Agent
  await page.waitForSelector('button:has-text("Add Agent")', { timeout: 15000 });
  await page.locator('button:has-text("Add Agent")').click();
  await page.waitForSelector('.ant-modal', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);

  // Fill name
  const agentName = `Test Agent ${Date.now()}`;
  await page.locator('.ant-modal input[placeholder*="name" i]').fill(agentName);

  // Try type selection
  console.log('\n--- Attempting type selection ---');
  const typeSelect = page.locator('.ant-modal .ant-select').nth(0);
  await typeSelect.click();
  await page.waitForTimeout(300);
  const dropdownVisible = await page.locator('.ant-select-dropdown').isVisible().catch(() => false);
  console.log('Dropdown visible:', dropdownVisible);

  if (dropdownVisible) {
    // Try clicking the first option
    const firstOption = page.locator('.ant-select-dropdown [role="option"]').first();
    const optionText = await firstOption.textContent().catch(() => 'N/A');
    console.log('First option text:', optionText);
    await firstOption.click();
    await page.waitForTimeout(300);
  }

  // Check if the select shows a value
  const selectValue = await page.locator('.ant-modal .ant-select').nth(0).textContent().catch(() => 'N/A');
  console.log('Type select value after click:', selectValue);

  // Submit
  console.log('\n--- Submitting form ---');
  await page.locator('.ant-modal button.ant-btn-primary').click();
  await page.waitForTimeout(2000);

  // Check for errors/toasts
  const toastText = await page.locator('.ant-message').textContent().catch(() => 'no toast');
  console.log('Toast message:', toastText);

  const modalStillOpen = await page.locator('.ant-modal').isVisible().catch(() => false);
  console.log('Modal still open:', modalStillOpen);

  // Reload and check table
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);

  const afterCount = await page.locator('.ant-table-tbody tr').count();
  console.log('Rows after:', afterCount);

  const allRows = await page.locator('.ant-table-tbody tr').evaluateAll(rows => 
    rows.map(r => r.textContent?.substring(0, 80))
  );
  console.log('Table rows:', JSON.stringify(allRows, null, 2));

  if (logs.length) { console.log('\nConsole errors:'); logs.forEach(l => console.log(l)); }

  await browser.close();
})().catch(e => console.error('Error:', e.message));
