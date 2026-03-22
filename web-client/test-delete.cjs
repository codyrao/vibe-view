const { chromium } = require('@playwright/test');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(async () => {
    const r = await fetch('http://localhost:3000/api/v1/auth/login', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({username:'admin', password:'admin123'})
    });
    const d = await r.json();
    const token = d.data.token;
    localStorage.setItem('auth-storage', JSON.stringify({state:{token, isAuthenticated:true}}));
  });
  await page.goto('http://localhost:3000/agents');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-content table tr').length > 1, {timeout:8000}).catch(()=>{});
  // Click delete button
  const lastRow = page.locator('.ant-table-content table tr:has(td)').last();
  await lastRow.getByRole('button', { name: /delete/i }).click().catch(e => console.log('Click err:', e.message));
  await page.waitForTimeout(2000);
  // Check what modals/overlays are visible
  const modalInfo = await page.evaluate(() => {
    const antModal = document.querySelector('.ant-modal-confirm');
    const popconfirm = document.querySelector('.ant-popconfirm');
    const allModals = [...document.querySelectorAll('[class*="modal"]')].map(el => el.className).join(' | ');
    const bodyHTML = document.body.innerHTML.substring(0, 2000);
    return { hasModalConfirm: !!antModal, hasPopconfirm: !!popconfirm, allModals, bodyHTML };
  });
  console.log('Modal info:', JSON.stringify(modalInfo, null, 2));
  await browser.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
