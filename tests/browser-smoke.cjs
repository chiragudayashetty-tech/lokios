const { chromium } = require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
const fs = require('fs')
const artifactDir = process.env.LOKIOS_ARTIFACT_DIR || 'tests/artifacts'
fs.mkdirSync(artifactDir, { recursive: true })
const user = {id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'fixture@example.test',app_metadata:{},user_metadata:{}}
const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const token = `${enc({alg:'HS256',typ:'JWT'})}.${enc({sub:user.id,role:'authenticated',exp:4102444800})}.signature`
const session = {access_token:token,refresh_token:'fixture',token_type:'bearer',expires_at:4102444800,expires_in:3600,user}
;(async () => {
 const browser = await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
 for (const [name,width,height] of [['mobile-360',360,800],['mobile-390',390,844],['mobile-430',430,932],['desktop',1440,900]]) {
  const context = await browser.newContext({viewport:{width,height}, reducedMotion: width === 360 ? 'reduce' : 'no-preference'})
  await context.addCookies([{name:'sb-127-auth-token', value:'base64-'+enc(session), domain:'127.0.0.1',path:'/'}])
  await context.addInitScript(({user}) => { localStorage.setItem('lokios_cached_user',JSON.stringify(user)); const RealDate=Date; class FixtureDate extends RealDate { constructor(...args) { super(...(args.length ? args : ['2027-01-05T12:00:00'])) } static now() { return new RealDate('2027-01-05T12:00:00').getTime() } }; window.Date=FixtureDate }, {user})
  const started = performance.now()
  const page = await context.newPage(); await page.goto('http://127.0.0.1:3100/today',{waitUntil:'networkidle',timeout:30000});
  if (!page.url().endsWith('/today')) throw new Error('Authentication fixture did not reach Today')
  await page.getByText('Prepare the launch brief', {exact:true}).first().waitFor()
  if (await page.locator('nav[aria-label="Primary"] a').count() !== 5) throw new Error('Expected five mobile destinations')
  if (await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw new Error('Horizontal overflow on Today')
  if(width < 768) { const bottom = await page.getByText('Call the studio', {exact:true}).first().evaluate(el=>el.getBoundingClientRect().bottom); if(bottom > height) throw new Error('Priorities extend below the first screen') }
  await page.screenshot({path:`${artifactDir}/today-${name}.png`,fullPage:true})
  await page.getByText('Daily check-in', {exact:false}).first().click()
  const checkIn = page.locator('.v2-checkin-grid')
  const checkInStart = performance.now()
  for (const [label, value] of [['Sleep duration in hours','7.5'],['Weight in kg','72'],['Quick journal','A fixture journal entry']]) {
    const field = checkIn.getByLabel(label, {exact:true})
    await field.fill(value)
    await field.blur()
    await field.locator('..').getByText('Saved',{exact:true}).waitFor()
  }
  await checkIn.getByRole('button',{name:'3 min',exact:true}).click()
  await checkIn.locator('.v2-checkin-field').first().getByText('Saved',{exact:true}).waitFor()
  console.log(name, 'four check-in fixture saves in seconds:', ((performance.now() - checkInStart) / 1000).toFixed(1))
  await page.screenshot({path:`${artifactDir}/check-in-${name}.png`,fullPage:true})

  if(name === 'desktop') { await page.getByRole('button',{name:'Complete Prepare the launch brief'}).click(); await page.getByRole('button',{name:'Complete Prepare the launch brief'}).waitFor({state:'detached',timeout:5000}) }
  await page.getByRole('button',{name:'Quick add'}).click(); await page.getByLabel('Task', {exact:true}).fill('Fixture task'); await page.getByRole('button',{name:'Close',exact:true}).click()
  console.log(name, 'automated Today and capture check seconds:', ((performance.now() - started) / 1000).toFixed(1))
  for (const route of ['plans', 'workspace', 'budget', 'progress']) {
    await page.goto(`http://127.0.0.1:3100/${route}`, {waitUntil:'networkidle'})
    if (!page.url().endsWith('/' + route)) throw new Error('Unexpected redirect on ' + route)
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Horizontal overflow on ' + route)
    await page.screenshot({path:`${artifactDir}/${route}-${name}.png`,fullPage:true})
  }
  await page.getByRole('link',{name:'Workspace',exact:true}).last().click(); await page.getByText('Project notes').waitFor(); await page.getByText('Project notes').click()
  await context.setOffline(true)
  await page.locator('.tiptap').fill(`Edited fixture document on ${name}`)
  await page.getByText('Offline · draft kept on this device').waitFor()
  if (!(await page.evaluate(() => Object.entries(localStorage).some(([key, value]) => key.startsWith('lokios_draft_') && value.includes('Edited fixture document'))))) throw new Error('Missing local offline draft')
  await context.setOffline(false)
   await page.getByText('Saved',{exact:true}).waitFor({timeout:5000});
  await page.screenshot({path:`${artifactDir}/editor-${name}.png`,fullPage:true})
  await page.getByRole('button',{name:'All pages'}).click(); await page.getByText('Project notes').click(); if (!(await page.locator('.tiptap').innerText()).includes('Edited fixture document')) throw new Error('Document did not persist')
  console.log(name, 'PASS: five destinations, three priorities, no Today overflow, capture opens, editor saves and reloads')
  await context.close()
 }
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
