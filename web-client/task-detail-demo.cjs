const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // 1. Login
  await page.goto('http://localhost:3000/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[id="login_username"]', 'admin');
  await page.fill('input[id="login_password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  console.log('[OK] Logged in');

  // 2. Navigate to tasks
  await page.goto('http://localhost:3000/tasks');
  await page.waitForLoadState('networkidle');
  console.log('[OK] Tasks page loaded');

  // 3. Create a new task first
  await page.getByRole('button', { name: /Add Task/i }).click();
  await page.waitForSelector('.ant-modal', { timeout: 5000 });
  await page.fill('input[placeholder*="task title"]', 'ClaudeCode Demo Task');
  await page.fill('textarea[placeholder*="description"]', 'Testing ClaudeCode chat interface');
  await page.click('.ant-modal button:has-text("OK")');
  await page.waitForTimeout(2000);
  console.log('[OK] Task created');

  // 4. Click the task card to open detail drawer
  // Find task title element (CSS module - taskTitle)
  const taskTitle = page.locator('[class*="taskTitle"]').first();
  const hasTask = await taskTitle.isVisible().catch(() => false);
  if (!hasTask) {
    console.log('[WARN] No task cards found - skipping detail test');
    await browser.close();
    return;
  }

  await taskTitle.click();
  await page.waitForSelector('.ant-drawer', { timeout: 5000 });
  console.log('[OK] Task detail drawer opened');

  // 5. Check drawer content
  const drawerTitle = await page.locator('.ant-drawer-title').textContent().catch(() => '');
  console.log('[INFO] Drawer title:', drawerTitle);

  // 6. Send a message in Standard mode
  const inputArea = page.locator('.ant-drawer textarea[placeholder*="message"], .ant-drawer input[placeholder*="message"], .ant-drawer .ant-input');
  const inputVisible = await inputArea.first().isVisible().catch(() => false);
  if (inputVisible) {
    await inputArea.first().fill('Hello ClaudeCode, can you explain what you can do?');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(3000);
    console.log('[OK] Message sent in Standard mode');

    // Check if response appeared
    const assistantMsgs = await page.locator('.ant-drawer [class*="assistantMessage"]').count();
    console.log('[INFO] Assistant messages count:', assistantMsgs);
  }

  // 7. Switch to Terminal mode
  const terminalTab = page.locator('.ant-drawer').locator('text=Terminal Mode').or(page.locator('.ant-drawer').locator('text=Terminal'));
  const terminalTabVisible = await terminalTab.isVisible().catch(() => false);
  if (terminalTabVisible) {
    await terminalTab.click();
    await page.waitForTimeout(500);

    // Try to find terminal input
    const termInput = page.locator('.ant-drawer input[placeholder*="command"], .ant-drawer .ant-input-affix-wrapper input');
    const termInputVisible = await termInput.isVisible().catch(() => false);
    if (termInputVisible) {
      await termInput.fill('ls -la');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2000);
      console.log('[OK] Command sent in Terminal mode');
    }
  }

  // 8. Take a screenshot of the drawer
  const drawer = page.locator('.ant-drawer');
  if (await drawer.isVisible()) {
    const screenshot = await drawer.screenshot({ path: 'e2e/screenshots/task-detail-chat.png' });
    console.log('[OK] Screenshot saved: e2e/screenshots/task-detail-chat.png');
  }

  // 9. Close drawer
  await page.click('.ant-drawer-close');
  await page.waitForTimeout(500);
  console.log('[OK] Drawer closed');

  console.log('\nConsole errors during test:', errors.length === 0 ? 'None' : errors);
  await browser.close();
  console.log('\n[DONE] Task detail chat demo complete');
})();
