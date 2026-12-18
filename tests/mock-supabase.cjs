// Local-only browser fixture; never contacts or writes a real Supabase project.
const http = require('http')
const user = { id:'11111111-1111-4111-8111-111111111111', aud:'authenticated', role:'authenticated', email:'fixture@example.test', app_metadata:{}, user_metadata:{}, created_at:'2026-01-01T00:00:00Z' }
const tasks = ['Prepare the launch brief','Review the project plan','Call the studio'].map((title,i)=>({id:`task-${i+1}`,user_id:user.id,title,status:'pending',type:'custom',difficulty:'MEDIUM',estimate_minutes:30,due_date:'2027-01-05',created_at:'2027-01-01T00:00:00Z'}))
const finance = { budget_logs: [], business_expenses: [] }
const habits = [{id:'habit-1',user_id:user.id,title:'Take a walk',is_active:true,frequency_days:[0,1,2,3,4,5,6],created_at:'2027-01-01T00:00:00Z'}]
const checkIns = Object.fromEntries(['speaking_logs','sleep_logs','weight_logs','journal_entries'].map(table => [table, []]))
let docs = [{id:'doc-1',user_id:user.id,title:'Project notes',parent_id:null,version:1,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A place to think.'}]}]},created_at:'2027-01-01T00:00:00Z',updated_at:'2027-01-01T00:00:00Z',archived_at:null}]
http.createServer((req,res) => {
 res.setHeader('Access-Control-Allow-Origin','*'); res.setHeader('Access-Control-Allow-Headers','*'); res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,DELETE,OPTIONS'); res.setHeader('Content-Type','application/json');
 if(req.method==='OPTIONS') { res.writeHead(204); return res.end() }
 if(req.url.startsWith('/auth/v1/user')) return res.end(JSON.stringify(user))
 let body=''; req.on('data',c=>body+=c); req.on('end',()=>{
  let payload={}; try {payload=JSON.parse(body || '{}')} catch {}
  const path=req.url.split('?')[0].split('/').pop(); let rows = path==='tasks'?tasks:path==='habits'?habits:path==='workspace_documents'?docs:[]
  if (path === 'calendar_events') rows = [{
    id: 'fixture-event', user_id: user.id,
    start_time: '2027-01-05T12:00:00.000Z', end_time: '2027-01-05T13:00:00.000Z',
  }]
  if (path === 'tasks' && req.method === 'POST') {
    const task = { id: require('node:crypto').randomUUID(), ...payload }
    tasks.push(task)
    rows = [task]
  }
  if (finance[path]) {
    rows = finance[path]
    if (req.method === 'POST') {
      const entry = { id: require('node:crypto').randomUUID(), ...payload }
      finance[path].push(entry)
      rows = [entry]
    }
  }
  if (checkIns[path]) {
    const records = checkIns[path]
    rows = records
    if (req.method === 'POST') {
      const previous = ['sleep_logs','weight_logs'].includes(path) && records.find(row => row.date === payload.date)
      const row = previous || { id: require('node:crypto').randomUUID() }
      Object.assign(row, payload)
      if (!previous) records.push(row)
      rows = [row]
    }
    if (req.method === 'PATCH') {
      const id = new URL(req.url,'http://fixture').searchParams.get('id')?.replace('eq.','')
      const record = records.find(row => row.id === id)
      if (record) Object.assign(record, payload)
      rows = record ? [record] : []
    }
  }
  if(req.method==='POST' && path==='workspace_documents') { const row={id:`doc-${docs.length+1}`,version:1,content:{type:'doc',content:[{type:'paragraph'}]},archived_at:null,...payload}; docs.push(row); rows=[row] }
  if(req.method==='PATCH' && path==='workspace_documents') { const id=new URL(req.url,'http://fixture').searchParams.get('id')?.replace('eq.',''); const doc=docs.find(d=>d.id===id); if(doc) Object.assign(doc,payload); rows=doc?[doc]:[] }
  if(req.method==='PATCH' && path==='tasks') { const id=new URL(req.url,'http://fixture').searchParams.get('id')?.replace('eq.',''); const task=tasks.find(t=>t.id===id); if(task) Object.assign(task,payload); rows=task?[task]:[] }
  if(req.headers.accept?.includes('application/vnd.pgrst.object')) { if(!rows.length) {res.writeHead(406);return res.end('{}')} return res.end(JSON.stringify(rows[0])) }
  res.end(JSON.stringify(rows))
 })
}).listen(54329,'127.0.0.1')
