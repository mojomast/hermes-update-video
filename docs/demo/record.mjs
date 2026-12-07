// CDP screencast of the page at the shim window's viewport (280x370 CSS px, 2x), dark scheme.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const [,, url, dir] = process.argv
const DURATION_MS = 25500
fs.mkdirSync(dir, { recursive: true })
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--autoplay-policy=no-user-gesture-required','--mute-audio','--user-data-dir=/tmp/chr-demo-'+Date.now(),'--remote-debugging-port=9336','about:blank'], {stdio:'ignore'})
await new Promise(r=>setTimeout(r,2000))
const tabs = await (await fetch('http://127.0.0.1:9336/json')).json()
const ws = new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl)
await new Promise(r=>ws.onopen=r)
let id=0; const pend=new Map(); const frames=[]
const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}))})
ws.onmessage=e=>{const m=JSON.parse(e.data)
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);return}
  if(m.method==='Page.screencastFrame'){const n=String(frames.length).padStart(5,'0');fs.writeFileSync(`${dir}/f${n}.jpg`,Buffer.from(m.params.data,'base64'));frames.push(m.params.metadata.timestamp);send('Page.screencastFrameAck',{sessionId:m.params.sessionId})}}
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride',{width:280,height:370,deviceScaleFactor:2,mobile:false})
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]})
await send('Page.navigate',{url})
await new Promise(r=>setTimeout(r,800))
// Screenshots honour deviceScaleFactor (the screencast delivers CSS-pixel frames), so poll them.
const t0 = Date.now()
while (Date.now() - t0 < DURATION_MS) {
  const ts = Date.now() / 1000
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 })
  const n = String(frames.length).padStart(5, '0')
  fs.writeFileSync(`${dir}/f${n}.jpg`, Buffer.from(r.data, 'base64'))
  frames.push(ts)
}
const info = await send('Runtime.evaluate',{expression:"JSON.stringify({clipHidden:document.getElementById('clip')?.hidden, text:document.body.innerText.slice(0,200)})",returnByValue:true})
fs.writeFileSync(`${dir}/times.json`, JSON.stringify(frames))
console.error('frames', frames.length, info.result?.value)
chrome.kill(); process.exit(0)
