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
  if (process.env.LOKIOS_INACTIVITY_ONLY) continue
  if (process.env.LOKIOS_VIEWPORT && name !== process.env.LOKIOS_VIEWPORT) continue
  const context = await browser.newContext({viewport:{width,height}, reducedMotion: width === 360 ? 'reduce' : 'no-preference'})
  await context.addCookies([{name:'sb-127-auth-token', value:'base64-'+enc(session), domain:'127.0.0.1',path:'/'}])
  await context.addInitScript(({user}) => { localStorage.setItem('lokios_cached_user',JSON.stringify(user)); localStorage.setItem('lokios_settings', JSON.stringify({intelligence:{workStart:'12:00',workEnd:'14:00',bufferPercent:20}})); const RealDate=Date; class FixtureDate extends RealDate { constructor(...args) { super(...(args.length ? args : ['2027-01-05T12:00:00'])) } static now() { return new RealDate('2027-01-05T12:00:00').getTime() } }; window.Date=FixtureDate }, {user})
  const started = performance.now()
  const page = await context.newPage(); await page.addLocatorHandler(page.getByRole('dialog', {name:'Achievement unlocked'}), async dialog => dialog.getByRole('button', {name:'Collect'}).click()); await page.goto('http://127.0.0.1:3100/today',{waitUntil:'networkidle',timeout:30000});
  if (!page.url().endsWith('/today')) throw new Error('Authentication fixture did not reach Today')
  await page.getByText('Prepare the launch brief', {exact:true}).first().waitFor()
  if (await page.locator('nav[aria-label="Primary"] a').count() !== 5) throw new Error('Expected five mobile destinations')
  if (await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw new Error('Horizontal overflow on Today')
  if(width < 768) { const bottom = await page.getByText('Call the studio', {exact:true}).first().evaluate(el=>el.getBoundingClientRect().bottom); if(bottom > height) throw new Error('Priorities extend below the first screen') }
  await page.screenshot({path:`${artifactDir}/today-${name}.png`,fullPage:true})
  await page.getByText('Why these tasks?', {exact:true}).click()
  await page.getByText('48 available minutes after calendar commitments and buffer.').waitFor({timeout:5000})
  await page.getByText('Why these tasks?', {exact:true}).click()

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
  await page.getByRole('button',{name:'Quick add'}).click()
  const title = 'Fixture task ' + name
  const capture = page.locator('.v2-capture')
  await capture.getByLabel('Task', {exact:true}).fill(title)
  await capture.getByRole('button',{name:'Save',exact:true}).click()
  await capture.waitFor({state:'detached'})
  const savedTasks = await fetch('http://127.0.0.1:54329/rest/v1/tasks').then(response => response.json())
  if (savedTasks.filter(task => task.title === title).length !== 1) throw new Error('Task capture did not persist once')
  console.log(name, 'automated check-in and saved capture seconds:', ((performance.now() - started) / 1000).toFixed(1))
  if (name === 'desktop') {
    for (const [kind, table] of [['expense','budget_logs'],['business','business_expenses']]) {
      await page.getByRole('button',{name:'Quick add'}).click()
      await capture.getByRole('button',{name:kind,exact:true}).click()
      await capture.getByLabel('Description').fill('Fixture ' + kind)
      await capture.getByLabel('Amount').fill('35.50')
      await capture.getByRole('button',{name:'Save',exact:true}).click()
      await capture.waitFor({state:'detached'})
      const rows = await fetch('http://127.0.0.1:54329/rest/v1/' + table).then(response => response.json())
      if (rows.filter(row => row.description === 'Fixture ' + kind && Number(row.amount) === 35.5).length !== 1) throw new Error('Missing finance fixture write: ' + table)
    }
    console.log('desktop PASS: one personal and one business expense saved to separate tables')
  }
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
 for (const [days, date] of [[7, '2027-01-12'], [30, '2027-02-04']]) {
  const context = await browser.newContext({viewport:{width:390,height:844}})
  await context.addCookies([{name:'sb-127-auth-token', value:'base64-'+enc(session), domain:'127.0.0.1',path:'/'}])
  await context.addInitScript(({user,date}) => {
    localStorage.setItem('lokios_cached_user',JSON.stringify(user))
    const NativeDate = Date
    class TestDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [date+'T12:00:00Z'])) }
      static now() { return NativeDate.parse(date+'T12:00:00Z') }
    }
    window.Date = TestDate
  }, {user,date})
  const page = await context.newPage()
  const penaltyWrites = []
  page.on('request', request => {
    if (request.method() === 'GET') return
    if (/\/rest\/v1\/(habit_logs|xp_history|rpc\/(award_xp|revoke_xp))/.test(request.url())) penaltyWrites.push(request.url())
  })
  await page.goto('http://127.0.0.1:3100/today', {waitUntil:'networkidle'})
  await page.getByRole('button',{name:'Complete Review the project plan'}).waitFor()
  await page.getByText('Daily check-in').waitFor()
  if (await page.locator('.v2-checkin-grid').count()) throw new Error('Check-in opened on return')
  if (penaltyWrites.length) throw new Error('Unexpected tracking or XP writes after inactivity')
  console.log(`PASS: ${days}-day simulated return leaves check-in closed, shows overdue work, and makes no tracking or XP writes`)
  await context.close()
 }
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
