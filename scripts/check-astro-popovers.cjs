const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const http = require('node:http')
const { chromium } = require('playwright')
const { buildSync } = require('esbuild')
const editableScript = buildSync({ entryPoints: [path.resolve(__dirname, '../packages/lumen-cms-astro/src/client/storyblokEditable.ts')], bundle: true, write: false, format: 'iife', globalName: 'fixtureEditable' }).outputFiles[0].text

async function checkDrawerMotion(group, reduced) {
 const heights = await group.evaluate(async (menu, reduced) => {
  const height = () => menu.getBoundingClientRect().height
  const summary = menu.querySelector('summary')
  const panel = summary.nextElementSibling
  const settle = () => new Promise(resolve => {
   const frame = () => panel.getAnimations().length ? requestAnimationFrame(frame) : resolve()
   frame()
  })
  const halfway = () => {
   const animation = panel.getAnimations()[0]
   animation.pause()
   animation.currentTime = 125
   return height()
  }
  await settle()
  const full = height()
  summary.click()
  if (reduced) return { immediate: !menu.open && !panel.getAnimations().length }
  const closing = halfway()
  const visibleWhileClosing = menu.open
  summary.click()
  const reversed = height()
  await settle()
  const restored = height()
  summary.click()
  await settle()
  const closed = height()
  summary.click()
  const opening = halfway()
  panel.getAnimations()[0].play()
  await settle()
  return { closed, full, closing, opening, reversed, restored, final: height(), visibleWhileClosing }
 }, reduced)
 if (reduced) return assert(heights.immediate)
 assert(heights.visibleWhileClosing)
 for (const middle of [heights.opening, heights.closing]) assert(middle > heights.closed && middle < heights.full)
 assert(Math.abs(heights.reversed - heights.closing) < 1, 'Reversal starts at the painted height')
 assert.equal(heights.restored, heights.full)
 assert.equal(heights.final, heights.full)
}

async function checkRouteMenus(page, base, mode) {
 const drawer = page.locator('#lm-left-drawer')
 const toggle = page.getByRole('button', { name: 'Drawer left toggle' })
 const expectBranch = async (...ids) => {
  await drawer.waitFor({ state: 'visible' })
  await page.waitForFunction(expected => {
   const open = document.querySelectorAll('#lm-left-drawer [data-drawer-menu][open]')
   return JSON.stringify(Array.from(open, el => el.dataset.drawerMenu)) === JSON.stringify(expected)
  }, ids)
 }
 const openMenu = id => drawer.locator(`[data-drawer-menu="${id}"] > summary`).click()
 await page.setViewportSize({ width: 1280, height: 800 })
 await page.goto(base + '/navigation-fixtures/' + mode + '-product/')
 await toggle.click()
 await expectBranch()
 await openMenu('Product')
 await openMenu('Solutions')
 await openMenu('Teams')
 await expectBranch('Solutions', 'Teams')
 // Reopen before the new section's expansion can finish.
 await toggle.evaluate(button => {
  document.querySelector('#lm-left-drawer [data-drawer-menu="Resources"] > summary').click()
  button.click()
  button.click()
 })
 await expectBranch()
 await openMenu('Solutions')
 await openMenu('Teams')
 await drawer.getByRole('link', { name: 'Visit solutions' }).click()
 await page.waitForURL('**/' + mode + '-solutions/')
 await page.setViewportSize({ width: 375, height: 812 })
 await toggle.click()
 await expectBranch()
 for (const close of [() => page.keyboard.press('Escape'), () => page.mouse.click(370, 400)]) {
  await openMenu('Resources')
  await expectBranch('Resources')
  await close()
  await drawer.waitFor({ state: 'hidden' })
  await toggle.click()
  await expectBranch()
 }
}

async function checkNavigation(page, base) {
 for (const mode of ['published', 'preview']) {
  for (const reduced of [false, true]) {
   await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
   await page.setViewportSize({ width: 1280, height: 800 })
   await page.goto(base + '/navigation-fixtures/' + mode + '/')
   const root = page.locator('[data-lm-drawers]')
   await root.locator('[open]#lm-right-drawer').waitFor()
   const menus = page.locator('nav [data-lm-menu]')
   await menus.first().hover()
   await menus.nth(1).hover()
   // Click the third trigger during the previous hover handoff.
   const last = menus.last().locator('[data-menu-trigger]')
   const panel = menus.last().locator('[data-menu-panel]')
   const state = await last.evaluate(trigger => {
    trigger.click()
    const incoming = trigger.nextElementSibling
    const outgoing = document.querySelector('nav [data-menu-panel][inert]')
    let continuous = false
    if (outgoing) {
     // Sample the same frame on both surfaces, independent of runner speed.
     for (const el of [incoming, outgoing]) {
      const animation = el.getAnimations()[0]
      animation.pause()
      animation.currentTime = 90
     }
     const a = incoming.getBoundingClientRect(), b = outgoing.getBoundingClientRect()
     const opacity = Number(getComputedStyle(incoming).opacity)
     continuous = ['x', 'y', 'width', 'height'].every(key => Math.abs(a[key] - b[key]) < 1)
      && opacity > 0 && opacity < 1 && getComputedStyle(outgoing).opacity === '1'
     for (const el of [incoming, outgoing]) el.getAnimations()[0].play()
    }
    return { active: !incoming.hidden && !incoming.inert, topLayer: incoming.matches(':popover-open'),
     retiring: !!outgoing, continuous, moving: incoming.getAnimations().length > 0 }
   })
   assert.deepEqual(state, { active: true, topLayer: mode === 'published', retiring: !reduced, continuous: !reduced, moving: !reduced })
   await page.waitForFunction(() => document.querySelectorAll('nav [data-menu-panel]:not([hidden])').length === 1)
   await last.press('ArrowDown')
   assert.equal(await panel.locator(':focus').count(), 1)
   await page.keyboard.press('Escape')
   assert.equal(await last.evaluate(el => document.activeElement === el), true)
   await last.press('Enter')
   await page.mouse.click(700, 700)
   assert.equal(await panel.isVisible(), false, mode + ' outside click, reduced=' + reduced)

   const left = root.locator('#lm-left-drawer')
   const toggle = page.getByRole('button', { name: 'Drawer left toggle' })
   await toggle.click()
   const group = left.locator('[data-drawer-menu="Product"]')
   const heading = group.locator('summary.fixture-trigger h1')
   assert.equal(await heading.innerText(), 'NAV MENU')
   assert.equal(await group.evaluate(el => !el.open && getComputedStyle(el).backgroundColor === 'rgb(255, 0, 0)'), true)
   await group.locator('summary').press('Enter')
   assert.equal(await group.evaluate(el => el.open && getComputedStyle(el).backgroundColor === 'rgb(255, 0, 0)'), true)
   await checkDrawerMotion(group, reduced)
   assert.equal(await left.locator('[data-drawer-menu="Solutions"] summary :is(a,button,[data-lm-action])').count(), 0)
   assert.equal(await left.locator('[data-drawer-menu="Resources"] summary').innerText(), 'Resources')
   await toggle.click()
   assert.equal(await left.evaluate(el => el.open), !reduced)
   await toggle.evaluate(el => el.click())
   await page.waitForFunction(() => {
    const el = document.querySelector('#lm-left-drawer')
    return el.open && !el.hasAttribute('data-offscreen') && getComputedStyle(el).transform === 'none'
   })
   assert.equal(await left.locator('[data-drawer-menu][open]').count(), 0)
   await toggle.click()
   await left.waitFor({ state: 'hidden' })
   await page.setViewportSize({ width: 375, height: 812 })
   const right = root.locator('#lm-right-drawer')
   await right.waitFor({ state: 'hidden' })
   await page.getByRole('button', { name: 'Drawer right toggle' }).click()
   assert.equal(await right.evaluate(el => el.matches(':modal')), true)
   await page.keyboard.press('Escape')
   await right.waitFor({ state: 'hidden' })
   await toggle.click()
   await left.locator('summary').first().waitFor()
   await page.mouse.click(370, 400)
   await left.waitFor({ state: 'hidden' })
   assert.equal(await toggle.evaluate(el => el === document.activeElement), true)
   await checkRouteMenus(page, base, mode)
  }
 }
 await page.emulateMedia({ reducedMotion: 'no-preference' })
}

async function main() {
 const root = path.resolve(__dirname, '../packages/lumen-cms-astro/dist/fixture')
 const server = http.createServer(async (req, res) => {
  try {
   const pathname = new URL(req.url, 'http://localhost').pathname
   const file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname))
   if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return }
   res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html')
   res.end(await fs.readFile(file))
  } catch { res.writeHead(404).end() }
 })
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
 let browser
 try {
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('https://a.storyblok.com/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="teal"/></svg>' }))
  await checkNavigation(page, 'http://127.0.0.1:' + server.address().port)
  for (const width of [375, 599, 600, 899, 900, 1280]) {
   await page.setViewportSize({ width, height: 812 })
   await page.goto(`http://127.0.0.1:${server.address().port}/__fixture/`)
   await page.waitForFunction(() => document.querySelector('#popover-regression-fixture [data-lm-menu]')?.dataset.initialized)
      await page.addScriptTag({ content: editableScript })
      await page.evaluate(() => window.fixtureEditable.initializeStoryblokEditable())
      await page.locator('#popover-regression-fixture').evaluate(el => { el.hidden = false })
      const drawerButton = page.locator('#lm-left-drawer .lm-outlined').filter({ hasText: 'Drawer action' })
      assert.equal(await drawerButton.getAttribute('href'), '#target')
      assert.equal(await drawerButton.evaluate(el => getComputedStyle(el).paddingLeft), '13px')
      const fixture = page.locator('#popover-regression-fixture')
      const header = fixture.locator('header')
      await fixture.evaluate(el => { el.style.cssText = 'position:fixed;inset:64px 0 auto;z-index:10000' })
      for (const edge of ['containerStart', 'containerEnd']) {
        const trigger = header.getByRole('button', { name: edge })
        const panel = header.locator('#menu-' + edge)
        assert.equal(await trigger.evaluate(el => getComputedStyle(el.closest('[data-menu-trigger]')).cursor), 'pointer')
        if (edge === 'containerEnd') {
          assert.equal(await trigger.evaluate(el => el.matches('.fixture-trigger-class.custom-title-button') && getComputedStyle(el).paddingLeft === '11px'), true)
        }
        const flag = header.locator('#menu-' + edge).locator('..').locator('.lm-menu-expand img')
        if (edge === 'containerStart') {
          assert.equal(await flag.evaluate(img => img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width <= 32), true)
        } else {
          assert.equal(await flag.count(), 0, 'Respect the indicator already supplied by the custom title button')
          assert.equal(await trigger.locator('.MuiButton-endIcon').isVisible(), true)
        }
        await trigger.hover()
        await panel.waitFor({ state: 'visible' })
        assert.equal(await header.locator('.lm-menu-open').count(), 1)
        assert.equal(await trigger.locator('xpath=ancestor-or-self::*[@data-menu-trigger][1]').locator('.lm-menu-collapse').isVisible(), true)
        await panel.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
        const result = await panel.evaluate((el, edge) => {
          const bounds = el.getBoundingClientRect()
          const nav = el.closest('nav').getBoundingClientRect()
          const footer = el.closest('header').nextElementSibling.getBoundingClientRect()
          const x = bounds.left + bounds.width / 2
          const y = Math.max(bounds.top, footer.top) + 2
          return {
            aligned: Math.abs(edge === 'containerStart' ? nav.left - bounds.left : nav.right - bounds.right) <= 1,
            padding: getComputedStyle(el).paddingLeft,
            aboveFooter: y < footer.bottom && y < bounds.bottom && el.contains(document.elementFromPoint(x, y))
          }
        }, edge)
        assert.deepEqual(result, { aligned: true, padding: '12px', aboveFooter: true })
        await panel.hover()
        assert.equal(await panel.isVisible(), true)
      }
      await fixture.locator('footer').hover({ position: { x: 2, y: 110 } })
      await header.locator('#menu-containerEnd').waitFor({ state: 'hidden' })
      const headline = header.getByRole('button', { name: 'containerStart' })
      await headline.focus()
      await headline.press('Space')
      assert.equal(await headline.getAttribute('aria-expanded'), 'true')
      await headline.press('Escape')
      assert.equal(await headline.getAttribute('aria-expanded'), 'false')
      await fixture.evaluate(el => el.removeAttribute('style'))
      for (const preview of [false, true]) {
        const trigger = page.getByRole('button', { name: `Notifications ${preview}`, exact: true })
        await trigger.click()
        const panel = page.locator(`#menu-popover-${preview}`)
        const geometry = await panel.evaluate(el => {
          const rect = el.getBoundingClientRect()
          return { horizontalOverflow: getComputedStyle(el).overflowX, left: rect.left, right: rect.right, topLayer: el.matches(':popover-open'), contentFits: el.scrollWidth <= el.clientWidth }
        })
        assert.equal(geometry.horizontalOverflow, 'hidden')
        assert.equal(geometry.contentFits, true, 'Long notification text must wrap within the panel')
        assert(geometry.left >= 0 && geometry.right <= width)
        assert.equal(geometry.topLayer, !preview)
        assert.equal(await panel.locator('.lm-card-cover-link').count(), preview ? 0 : 1)
        if (preview) {
          const text = panel.getByText('Editable notification text', { exact: true })
          await text.scrollIntoViewIfNeeded()
          assert.equal(await text.evaluate(el => {
            const rect = el.getBoundingClientRect()
            return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('[data-blok-uid]')?.getAttribute('data-blok-uid')
          }), '123-notification-text-true', 'The rich text itself must receive pointer hit testing, not the Card cover link')
          await page.evaluate(() => {
            document.addEventListener('click', event => {
              window.fixtureSelectedBlok = event.target.closest('[data-blok-uid]')?.getAttribute('data-blok-uid')
            }, { once: true })
          })
          await text.click()
          assert.equal(await page.evaluate(() => window.fixtureSelectedBlok), '123-notification-text-true')
          assert.equal(page.context().pages().length, 1, 'Editing notification text must not open a tab')
          assert.equal(await panel.locator('template[data-lm-editable-start="notification-true"]').count(), 1)
          // Model the Bridge's document-level click surface: it must be hittable
          // above the panel, otherwise selecting a nested blok never reaches it.
          await panel.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const overlay = document.createElement('button')
            overlay.id = 'editor-selection-overlay'
            overlay.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;z-index:2147483647`
            overlay.addEventListener('click', () => { overlay.dataset.selected = 'notification-true' })
            document.body.append(overlay)
          })
          const overlay = page.locator('#editor-selection-overlay')
          await overlay.click()
          assert.equal(await overlay.getAttribute('data-selected'), 'notification-true')
          await overlay.evaluate(el => el.remove())
        } else {
          await trigger.click()
        }
      }
      await page.locator('#popover-regression-fixture').evaluate(el => { el.hidden = true })
  }
  assert.deepEqual(errors, [])
  console.log('Navigation regressions passed for preview and published output, normal and reduced motion, and popovers at six widths')
 } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
