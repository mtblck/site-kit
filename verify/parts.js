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

/** A copy the browser refuses shows on the button. */
export async function copyFails({ newContext, base, site, ok, skip, fail }) {
  const context = await newContext({ viewport: { width: 1280, height: 800 } })
  await context.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }),
  )
  const page = await context.newPage()
  let word = null
  for (const { path } of site.pages) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    const button = page.locator('button:visible', { hasText: /^Copy$/ }).first()
    if (!(await button.count())) continue
    const handle = await button.elementHandle()
    await handle.click()
    word = await handle.textContent()
    break
  }
  if (word === null) skip('no Copy button to check')
  else if (word === 'Copy failed') ok('a copy that fails says so')
  else fail(`after a failed copy the button says "${word}"`)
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
