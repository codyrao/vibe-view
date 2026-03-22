const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();

  // Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');

  // Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForTimeout(2000);

  // Click the first task card
  const firstCard = await page.locator('[class*="taskCard"]').first();
  const cardText = await firstCard.textContent();
  console.log(`[INFO] Clicking task: ${cardText?.substring(0, 60)}`);

  await firstCard.click();
  await page.waitForTimeout(1000);

  // Check drawer opened
  const drawer = await page.locator('.ant-drawer-open, [class*="ant-drawer"]').count();
  console.log(`[INFO] Drawer visible: ${drawer > 0}`);

  // Check segmented control (terminal/standard modes)
  const segmented = await page.locator('.ant-segmented').count();
  console.log(`[INFO] Mode switcher: ${segmented > 0 ? 'visible' : 'NOT FOUND'}`);

  // Check if task info is shown
  const taskInfo = await page.locator('[class*="taskInfo"]').textContent().catch(() => null);
  console.log(`[INFO] Task info: ${taskInfo ? taskInfo.substring(0, 100) : 'NOT FOUND'}`);

  // Check if terminal or standard component rendered
  const terminal = await page.locator('[class*="terminal"]').count();
  const standard = await page.locator('[class*="messageList"], [class*="chatArea"]').count();
  console.log(`[INFO] Terminal elements: ${terminal}, Standard elements: ${standard}`);

  // Try switching to terminal mode
  await page.locator('.ant-segmented-item:has-text("Terminal")').click().catch(() => {
    return page.locator('.ant-segmented-item').nth(0).click();
  });
  await page.waitForTimeout(500);
  const termEl = await page.locator('[class*="xterm"], [class*="terminal"]').count();
  console.log(`[INFO] Terminal component after switch: ${termEl > 0 ? 'visible' : 'not found'}`);

  // Type in terminal
  const termInput = await page.locator('input[placeholder*="command"], [class*="xterm"] input, [class*="terminal"] input').count();
  console.log(`[INFO] Terminal input found: ${termInput > 0}`);

  // Switch to standard mode
  await page.locator('.ant-segmented-item:has-text("Standard")').click().catch(() => {
    return page.locator('.ant-segmented-item').nth(1).click();
  });
  await page.waitForTimeout(500);
  const msgInput = await page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').count();
  console.log(`[INFO] Standard message input: ${msgInput > 0 ? 'found' : 'not found'}`);

  // Close drawer
  await page.locator('.ant-drawer-close').click();
  await page.waitForTimeout(500);
  const drawerAfter = await page.locator('.ant-drawer-open').count();
  console.log(`[INFO] Drawer closed: ${drawerAfter === 0}`);

  await browser.close();
  console.log('[DONE]');
})();
