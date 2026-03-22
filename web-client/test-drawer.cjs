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
  await page.goto('http://localhost:3000/tasks');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  // Click first task card
  await page.locator('[class*="taskCard"]').first().click();
  await page.waitForTimeout(1000);
  // Check drawer close button
  const info = await page.evaluate(() => {
    const drawer = document.querySelector('.ant-drawer');
    const closeBtn = drawer ? drawer.querySelector('.ant-drawer-close') : null;
    return {
      drawerVisible: drawer ? drawer.offsetParent !== null : false,
      closeBtnHTML: closeBtn ? closeBtn.outerHTML : 'not found',
    };
  });
  console.log('Drawer info:', JSON.stringify(info, null, 2));

  // Try clicking close button
  const closeBtn = page.locator('.ant-drawer-close');
  const isVisible = await closeBtn.isVisible();
  console.log('Close btn visible:', isVisible);
  if (isVisible) {
    await closeBtn.click();
    await page.waitForTimeout(2000);
    const drawerAfter = await page.locator('.ant-drawer').isVisible().catch(() => false);
    console.log('Drawer visible after close click:', drawerAfter);
  }
  await browser.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
