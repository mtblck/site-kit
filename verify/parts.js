/** Checks on the parts the kit gives every site. A site without the part is passed over, and says so. */
import { MISSING } from './server.js'

/** The phone menu closes on Escape, on a tap outside and when focus leaves. */
export async function menuCloses({ newContext, base, site, ok, skip, fail }) {
  const context = await newContext({ viewport: { width: 390, height: 800 } })
  const page = await context.newPage()
  await page.goto(base + site.base, { waitUntil: 'networkidle' })
  const button = page.locator('header details > summary:visible')
  if (!(await button.count())) skip('no phone menu to check')
  else {
    const problems = []
    const open = () => button.evaluate((summary) => summary.parentElement.open)
    await button.click()
    if (!(await open())) problems.push("doesn't open")
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    if (await open()) problems.push('stays open on Escape')
    if (!(await button.evaluate((summary) => summary === document.activeElement))) problems.push("doesn't give focus back to its button on Escape")
    await button.click()
    await page.locator('h1').dispatchEvent('pointerdown')
    if (await open()) problems.push('stays open after a tap outside')
    await button.click()
    await page.locator('main a:visible').first().focus()
    if (await open()) problems.push('stays open when focus moves outside')
    if (problems.length) fail(`the phone menu ${problems.join(', ')}`)
    else ok('the phone menu closes on Escape and on a tap or focus outside')
  }
  await context.close()
}

/** An address the site doesn't have answers 404 with the site's own page, and a way back. */
export async function missingPage({ newContext, base, site, ok, fail }) {
  const context = await newContext({ viewport: { width: 390, height: 800 } })
  const page = await context.newPage()
  const response = await page.goto(base + site.base + MISSING, { waitUntil: 'networkidle' })
  if (response.status() !== 404) fail(`an unknown address answers ${response.status()}`)
  else if (!(await page.locator(`main a[href="${site.base}"]:visible`).count())) fail("the not-found page's content has no link to the overview")
  else ok('an unknown address answers 404 with a way back')
  await context.close()
}

/** A copy the browser refuses shows on the button, or in the status line beside it. */
export async function copyFails({ newContext, base, paths, ok, skip, fail }) {
  const context = await newContext({ viewport: { width: 1280, height: 800 } })
  await context.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }),
  )
  const page = await context.newPage()
  let word = null
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    const button = page.locator('button:visible', { hasText: /^Copy$/ }).first()
    if (!(await button.count())) continue
    const handle = await button.elementHandle()
    await handle.click()
    // Only what shows: a status line kept for screen readers is a pixel wide.
    word = await handle.evaluate((el) =>
      [el, ...el.parentElement.querySelectorAll('[role="status"]')]
        .filter((part) => part.getBoundingClientRect().width > 1)
        .map((part) => part.textContent)
        .join(' '),
    )
    break
  }
  if (word === null) skip('no Copy button to check')
  else if (word.includes('Copy failed')) ok('a copy that fails says so')
  else fail("a copy that fails doesn't show it")
  await context.close()
}

/** The theme switch changes the page, and the choice is kept on the next page. */
export async function themeSwitches({ newContext, base, site, ok, fail }) {
  const context = await newContext({ colorScheme: 'dark', viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const theme = () => page.getAttribute('html', 'data-theme')
  await page.goto(base + site.base, { waitUntil: 'networkidle' })
  if ((await theme()) !== 'dark') fail("the first visit doesn't follow the device's dark setting")
  await page.getByRole('button', { name: 'Use light theme' }).click()
  if ((await theme()) !== 'light') fail("the theme switch doesn't change the theme")
  await page.goto(base + site.pages.at(-1).path, { waitUntil: 'networkidle' })
  if ((await theme()) === 'light') ok('the theme follows the device, then the choice, on every page')
  else fail("the chosen theme isn't kept on the next page")
  await context.close()
}

/** The first page with `selector` on it, or null. */
async function pageWith(selector, context, { base, paths }) {
  const page = await context.newPage()
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    if (await page.locator(selector).count()) return page
  }
  return null
}

/** A loop plays while it's on screen, keeps to its button, and with reduced motion waits to be asked. */
export async function loopPlays(kit) {
  const { newContext, ok, skip, fail } = kit
  const selector = 'figure:has(> video[loop])'
  const problems = []
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const still = reducedMotion === 'reduce'
    const context = await newContext({ viewport: { width: 1280, height: 800 }, reducedMotion })
    const page = await pageWith(selector, context, kit)
    // Playwright's own Chromium has no H.264; Chrome does.
    const plays = page && (await page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')))
    if (!plays) {
      skip(page ? "this browser can't play MP4s, so the loop isn't checked; set CHROME_PATH to a Chrome" : 'no loop to check')
      await context.close()
      return
    }
    const when = still ? ' with reduced motion' : ''
    const figure = page.locator(selector).first()
    const paused = () => figure.locator('video').evaluate((video) => video.paused)
    const away = async () => {
      await page.evaluate(() => {
        const top = document.querySelector('figure:has(> video[loop])').getBoundingClientRect().top + scrollY
        scrollTo({ top: top > innerHeight ? 0 : document.body.scrollHeight, behavior: 'instant' })
      })
      await page.waitForTimeout(400)
    }
    const back = async () => {
      await figure.scrollIntoViewIfNeeded()
      await page.waitForTimeout(700)
    }
    await back()
    if ((await paused()) !== still) {
      problems.push(still ? 'plays by itself with reduced motion' : "doesn't play on screen")
      await context.close()
      continue
    }
    if (!still) {
      await away()
      if (!(await paused())) problems.push('keeps playing off screen')
      await back()
    }
    await figure.getByRole('button', { name: still ? 'Play the loop' : 'Pause the loop' }).click()
    await away()
    await back()
    if ((await paused()) === still) problems.push(`forgets its button${when}`)
    await context.close()
  }
  if (problems.length) fail(`the loop ${problems.join(', ')}`)
  else ok('a loop plays on screen, keeps to its button, and waits with reduced motion')
}

/** The tip button opens its menu, with both links. */
export async function tipButtonOpens({ newContext, base, site, ok, skip, fail }) {
  const context = await newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(base + site.base, { waitUntil: 'networkidle' })
  const button = page.getByRole('button', { name: 'Support' })
  // A site that has the button gives its repo's stars to the menu.
  if (!site.stars) skip('no tip button to check')
  else if (!(await button.count())) fail('the overview has no tip button, though site.config.js has `stars`')
  else {
    await button.click()
    const missing = []
    for (const href of ['https://ko-fi.com/mtblck', `https://github.com/${site.repo}`])
      if (!(await page.locator(`[popover] a[href="${href}"]:visible`).count())) missing.push(href)
    if (missing.length) fail(`the tip menu has no link to ${missing.join(' or ')}`)
    else ok('the tip button opens with both links')
  }
  await context.close()
}
