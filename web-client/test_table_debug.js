const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox']
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Capture console logs
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('[ERROR]', msg.text());
    else if (msg.type() === 'log') console.log('[LOG]', msg.text());
  });

  // Login via API
  const loginData = await page.evaluate(async () => {
    const r = await fetch('http://localhost:3001/api/v1/auth/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({username: 'admin', password: 'admin123'})
    });
    return r.json();
  });
  const token = loginData.data && loginData.data.token;
  console.log('Token:', token ? 'OK' : 'MISSING');

  // Set token in localStorage
  await page.goto('http://localhost:3001/login');
  await page.evaluate((tok) => {
    localStorage.setItem('auth-storage', JSON.stringify({state: {token: tok}}));
  }, token);

  // Navigate to agents page
  await page.goto('http://localhost:3001/agents');
  await page.waitForLoadState('networkidle');

  // Check initial table state
  const before = await page.evaluate(() => {
    const rows = document.querySelectorAll('.ant-table-content table tr');
    const texts = Array.from(rows).slice(1).map(r => r.textContent && r.textContent.trim().slice(0,50));
    return { rows: rows.length, firstFew: texts.slice(0, 3) };
  });
  console.log('Before create - rows:', before.rows, 'first:', before.firstFew);

  // Create an agent via API
  const agentName = 'E2E Test ' + Date.now();
  const createResult = await page.evaluate(async (name) => {
    const raw = localStorage.getItem('auth-storage');
    const token = raw ? JSON.parse(raw).state && JSON.parse(raw).state.token : null;
    const r = await fetch('http://localhost:3001/api/v1/agents', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token},
      body: JSON.stringify({name: name, type: 'claude_code', group_id: 1, is_default: false})
    });
    return {status: r.status, json: await r.json()};
  }, agentName);
  console.log('Create result:', createResult.status, createResult.json.id, createResult.json.name);

  // Reload and check
  await page.reload();
  await page.waitForLoadState('networkidle');

  // Check table after reload
  const after = await page.evaluate((name) => {
    const rows = document.querySelectorAll('.ant-table-content table tr');
    const texts = Array.from(rows).slice(1).map(r => r.textContent && r.textContent.trim().slice(0,80));
    const hasNew = texts.some(t => t && t.includes(name));
    return { rows: rows.length, texts: texts.slice(0, 5), hasNew };
  }, agentName);
  console.log('After reload - rows:', after.rows, 'has new agent:', after.hasNew);
  if (!after.hasNew) console.log('Texts:', JSON.stringify(after.texts));

  await browser.close();
})().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
