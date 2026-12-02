#!/usr/bin/env node
/**
 * 俄罗斯方块 E2E 冒烟测试。
 *
 * 验证：
 *   1. /tools/tetris 能通过 iframe 加载独立游戏页；
 *   2. 开始游戏、硬降得分、暂停/继续均正常工作；
 *   3. 手机视口下触控按钮可见且可操作。
 *
 * 用法：
 *   BASE_URL=http://localhost:4173 node scripts/e2e-tetris.mjs
 *   BASE_URL=https://vvzzv.com node scripts/e2e-tetris.mjs
 *
 * 退出码：0 全部通过；1 存在失败。
 */

import { chromium } from 'playwright'
import { mkdirSync } from 'fs'

const BASE = process.env.BASE_URL
if (!BASE) {
  console.error('Error: BASE_URL is required, e.g. BASE_URL=http://localhost:4173 node scripts/e2e-tetris.mjs')
  process.exit(1)
}

const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || '/tmp/tetris-e2e'
mkdirSync(SCREENSHOT_DIR, { recursive: true })

const failures = []

/** 断言条件成立，失败时记录到 failures。 */
function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  ✓ ${name}`)
  } else {
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
    failures.push(name)
  }
}

/** 等待遮罩层隐藏（游戏进行中）。 */
async function waitOverlayHidden(frame, timeout = 5000) {
  await frame.locator('#overlay').waitFor({ state: 'hidden', timeout })
}

/** 等待遮罩层显示并返回标题文本。 */
async function waitOverlayTitle(frame, timeout = 5000) {
  const overlay = frame.locator('#overlay')
  await overlay.waitFor({ state: 'visible', timeout })
  return (await frame.locator('#overlay-title').textContent())?.trim() || ''
}

/** 桌面端流程。 */
async function testDesktop(browser) {
  console.log('Desktop (1280×800):')
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(`${BASE}/tools/tetris`, { waitUntil: 'networkidle' })

  const frame = page.frameLocator('iframe.tetris-frame')
  check('游戏页 iframe 加载', await frame.locator('#board').isVisible())

  const initialTitle = await waitOverlayTitle(frame)
  check('初始遮罩显示标题', initialTitle.includes('俄罗斯方块'), initialTitle)

  await frame.getByRole('button', { name: '开始游戏' }).click()
  await waitOverlayHidden(frame)
  check('点击开始后遮罩隐藏', true)

  await frame.locator('#board').click()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(120)
  }

  const score = Number((await frame.locator('#score').textContent()) || '0')
  check('硬降后得分大于 0', score > 0, `score=${score}`)

  await page.keyboard.press('p')
  const pausedTitle = await waitOverlayTitle(frame)
  check('按 P 进入暂停', pausedTitle.includes('已暂停'), pausedTitle)

  await frame.getByRole('button', { name: '继续游戏' }).click()
  await waitOverlayHidden(frame)
  check('点击继续恢复游戏', true)

  // 连续硬降直到堆满，验证游戏结束流程。
  let overTitle = ''
  for (let i = 0; i < 220; i++) {
    await page.keyboard.press('Space')
    if (await frame.locator('#overlay').isVisible()) {
      overTitle = (await frame.locator('#overlay-title').textContent())?.trim() || ''
      break
    }
  }
  check('棋盘堆满后游戏结束', overTitle.includes('游戏结束'), overTitle)

  await page.screenshot({ path: `${SCREENSHOT_DIR}/desktop.png`, fullPage: true })
  await page.close()
}

/** 手机端流程。 */
async function testMobile(browser) {
  console.log('Mobile (390×844):')
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await page.goto(`${BASE}/tools/tetris`, { waitUntil: 'networkidle' })

  const frame = page.frameLocator('iframe.tetris-frame')
  check('触控按钮可见', await frame.locator('.touch-controls').isVisible())

  await frame.getByRole('button', { name: '开始游戏' }).click()
  await waitOverlayHidden(frame)

  const hardDrop = frame.locator('[data-action="drop"]')
  for (let i = 0; i < 4; i++) {
    await hardDrop.tap()
    await page.waitForTimeout(120)
  }
  const score = Number((await frame.locator('#score').textContent()) || '0')
  check('触控硬降后得分大于 0', score > 0, `score=${score}`)

  await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile.png`, fullPage: true })
  await page.close()
}

const browser = await chromium.launch()
try {
  await testDesktop(browser)
  await testMobile(browser)
} finally {
  await browser.close()
}

console.log('')
if (failures.length > 0) {
  console.error(`Failed: ${failures.length} check(s)`)
  process.exit(1)
}
console.log(`All checks passed. Screenshots: ${SCREENSHOT_DIR}`)
