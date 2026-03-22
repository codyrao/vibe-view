const { chromium } = require('@playwright/test');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text().substring(0, 300));
  });

  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(async () => {
    const response = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' }),
    });
    const data = await response.json();
    const token = data.data && data.data.token;
    const user = data.data && data.data.user;
    localStorage.setItem('auth-storage', JSON.stringify({ state: { user, token, isAuthenticated: true }, version: 0 }));
  });

  await page.evaluate(async () => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state.token : null;
    if (!token) { console.log('No token!'); return; }
    try {
      const listResp = await fetch('/api/v1/agents', { headers: { Authorization: 'Bearer ' + token } });
      const listData = await listResp.json();
      const agentIds = (listData.agents || []).map(function(a) { return a.id; });
      console.log('Found agents to delete:', agentIds.length);
      await Promise.allSettled(agentIds.map(function(id) {
        return fetch('/api/v1/agents/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
      }));
      console.log('Deleted agents');
    } catch(e) { console.log('Cleanup error:', e.message); }
  });

  await page.evaluate(async () => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state.token : null;
    const listResp = await fetch('/api/v1/agents', { headers: { Authorization: 'Bearer ' + token } });
    const listData = await listResp.json();
    console.log('Remaining agents after cleanup:', listData.agents ? listData.agents.length : 0);
  });

  await page.goto('http://localhost:3000/agents');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500);

  const state = await page.evaluate(function() {
    return {
      tableBody: !!document.querySelector('.ant-table-body'),
      emptyState: !!document.querySelector('.ant-empty'),
      rows: document.querySelectorAll('.ant-table-body tr').length,
      emptyText: (document.querySelector('.ant-empty-description') || {}).textContent,
    };
  });
  console.log('Page state after goToAgents:', JSON.stringify(state));

  await page.locator('button:has-text("Add Agent")').click();
  await page.waitForSelector('.ant-modal', { state: 'visible' });
  await page.waitForTimeout(500);

  const switchClass = await page.locator('.ant-modal .ant-switch').getAttribute('class');
  console.log('Switch class when modal opens:', switchClass);
  console.log('Switch has checked class:', switchClass && switchClass.includes('ant-switch-checked'));

  await browser.close();
})().catch(function(e) { console.error('Error:', e.message); });
