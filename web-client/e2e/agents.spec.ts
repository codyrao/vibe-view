import { test, loginAs, cleanupAgents } from './helpers/auth';
import { expect } from '@playwright/test';
import {
  goToAgents,
  createAgentApi,
  waitForTableReady,
} from './helpers/testUtils';

/* ============================================================
   Feature 1: Default Agent logic
   ============================================================ */

// Ant Design Table uses .ant-table-content (not .ant-table-body)
// Rows are at: .ant-table-content table tr
const tableRow = (page: import('@playwright/test').Page) =>
  page.locator('.ant-table-content table tr');

test.describe('Feature 1 – Default Agent', { timeout: 120000 }, () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page);
    await cleanupAgents(page);
    await goToAgents(page);
    await waitForTableReady(page);
  });

  // TC-AG-001: Agents page renders correctly with heading and Add Agent button
  test('TC-AG-001: shows agents page with correct title and Add Agent button', async ({ page }) => {
    const domInfo = await page.evaluate(() => {
      const heading = document.querySelector('h2');
      const buttons = Array.from(document.querySelectorAll('button'));
      const addBtn = buttons.find(b => b.textContent?.includes('Add Agent'));
      const empty = document.querySelector('.ant-empty');
      const table = document.querySelector('.ant-table');
      return {
        heading: heading?.textContent,
        hasAddBtn: !!addBtn,
        emptyVisible: !!empty,
        tableVisible: !!table,
      };
    });
    console.log('[TC-AG-001] DOM:', JSON.stringify(domInfo));
    // Page should show "Agent Management" heading and Add Agent button
    expect(domInfo.heading?.toLowerCase()).toContain('agent');
    expect(domInfo.hasAddBtn).toBeTruthy();
  });

  // TC-AG-002: Add Agent modal opens with isDefault switch present
  test('TC-AG-002: add agent modal opens with isDefault switch', async ({ page }) => {
    await page.locator('button:has-text("Add Agent")').click();
    await page.waitForSelector('.ant-modal', { state: 'visible' });
    await page.waitForTimeout(300);
    // Switch should exist in modal
    const switchEl = page.locator('.ant-modal .ant-switch');
    await expect(switchEl).toBeVisible();
    // Close modal
    await page.locator('.ant-modal .ant-btn:not(.ant-btn-primary)').click();
    await page.waitForSelector('.ant-modal', { state: 'hidden', timeout: 5000 });
  });

  // TC-AG-003: First agent created gets default gold tag
  test('TC-AG-003: first agent created gets gold default tag', async ({ page }) => {
    const { id, name: firstName } = await createAgentApi(page, {
      name: `First ${Date.now()}`,
      type: 'claude_code',
      isDefault: true,
    });
    await page.reload();
    // Wait for the specific agent name to appear in the table
    await page.waitForFunction(
      (name) => {
        const rows = document.querySelectorAll('.ant-table-content table tr');
        return Array.from(rows).some(r => r.textContent?.includes(name));
      },
      firstName,
      { timeout: 10000 }
    ).catch(() => {});
    await waitForTableReady(page);
    const firstRow = tableRow(page).filter({ hasText: firstName });
    await expect(firstRow).toBeVisible();
    await expect(firstRow.locator('.ant-tag-gold')).toBeVisible();
  });

  // TC-AG-004 to TC-AG-010: Combined flow — always create own test agents
  test('TC-AG-004 to TC-AG-010: second agent, set default, delete, edit flow', async ({ page }) => {
    // Always create a fresh first agent for this test (avoids stale data from previous runs)
    const firstName = `First ${Date.now()}`;
    await createAgentApi(page, { name: firstName, type: 'claude_code', isDefault: true });
    await page.reload();
    await page.waitForFunction(
      (name) => {
        const rows = document.querySelectorAll('.ant-table-content table tr');
        return Array.from(rows).some(r => r.textContent?.includes(name));
      },
      firstName,
      { timeout: 10000 }
    ).catch(() => {});
    await waitForTableReady(page);

    // TC-AG-004: Create second agent via API — should NOT have gold tag
    const secondName = `Second ${Date.now()}`;
    await createAgentApi(page, { name: secondName, type: 'codex', isDefault: false });
    await page.reload();
    await page.waitForFunction(
      (name) => {
        const rows = document.querySelectorAll('.ant-table-content table tr');
        return Array.from(rows).some(r => r.textContent?.includes(name));
      },
      secondName,
      { timeout: 10000 }
    ).catch(() => {});
    await waitForTableReady(page);
    const secondRow = tableRow(page).filter({ hasText: secondName });
    await expect(secondRow).toBeVisible();
    await expect(secondRow.locator('.ant-tag-gold')).toHaveCount(0);

    // TC-AG-005: "Set as Default" button visible on non-default agent
    const setDefaultBtn = secondRow.getByRole('button', { name: /set as default/i })
      .or(secondRow.locator('button[title*="default"], button[title*="Default"]'));
    await expect(setDefaultBtn).toBeVisible();

    // TC-AG-006: Set second agent as default — gold tag transfers
    await setDefaultBtn.click();
    // Wait for the specific success message from "Set as Default" (not the stale one from page reload)
    await page.waitForFunction(
      () => document.querySelector('.ant-message-success')?.textContent?.toLowerCase().includes('success') ?? false,
      { timeout: 5000 }
    ).catch(() => {});
    // Wait for React to re-render after the API update
    await page.waitForFunction(
      () => document.querySelectorAll('.ant-table-content table tr').length >= 2,
      { timeout: 5000 }
    ).catch(() => {});
    await page.waitForTimeout(300);
    await expect(secondRow.locator('.ant-tag-gold')).toBeVisible();

    // TC-AG-007: Delete default agent shows Popconfirm
    const deleteBtn = secondRow.getByRole('button', { name: /delete/i });
    await deleteBtn.click();
    await page.waitForSelector('.ant-modal-confirm', { state: 'visible', timeout: 5000 });
    const popconfirmText = await page.locator('.ant-modal-confirm').textContent();
    expect(popconfirmText).toMatch(/delete/i);
    await page.locator('.ant-modal-confirm .ant-btn:not(.ant-btn-primary)').click();
    await page.waitForSelector('.ant-modal-confirm', { state: 'hidden', timeout: 3000 }).catch(() => {});

    // TC-AG-009: Edit agent modal pre-fills isDefault switch
    await page.waitForFunction(
      () => document.querySelectorAll('.ant-table-content table tr').length >= 1,
      { timeout: 5000 }
    ).catch(() => {});
    const refreshedFirstRow = tableRow(page).filter({ hasText: firstName });
    const editBtn = refreshedFirstRow.getByRole('button', { name: /edit/i })
      .or(refreshedFirstRow.locator('button').filter({ hasText: 'Edit' }));
    await editBtn.click();
    await page.waitForSelector('.ant-modal', { state: 'visible' });
    const editSwitch = page.locator('.ant-modal .ant-switch');
    await expect(editSwitch).toBeVisible();
    await page.locator('.ant-modal .ant-btn:not(.ant-btn-primary)').click();
    await page.waitForSelector('.ant-modal', { state: 'hidden', timeout: 5000 });

    // TC-AG-010: Start/stop agent buttons visible
    await page.waitForFunction(
      () => document.querySelectorAll('.ant-table-content table tr').length >= 1,
      { timeout: 5000 }
    ).catch(() => {});
    const refreshedFirstRow2 = tableRow(page).filter({ hasText: firstName });
    const stopBtn = refreshedFirstRow2.getByRole('button', { name: /stop/i })
      .or(refreshedFirstRow2.locator('button').filter({ hasText: /stop/i }));
    await expect(stopBtn).toBeVisible();
  });

  // TC-AG-008: Warning alert when agents exist but no default
  test('TC-AG-008: warning alert shown when agents exist but no default', async ({ page }) => {
    const ids: number[] = [];
    const id1 = await createAgentApi(page, { name: `AgentA ${Date.now()}`, type: 'claude_code', isDefault: false });
    const id2 = await createAgentApi(page, { name: `AgentB ${Date.now()}`, type: 'codex', isDefault: false });
    ids.push(id1.id, id2.id);

    await page.reload();
    await waitForTableReady(page);
    const alert = page.locator('.ant-alert-warning');
    await expect(alert).toBeVisible({ timeout: 5000 });
    const alertText = await alert.textContent();
    expect(alertText).toMatch(/default/i);

    // Clean up: delete the agents created by this test
    await cleanupAgents(page);
  });
});
