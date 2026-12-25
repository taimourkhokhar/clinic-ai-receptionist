// node pictures.mjs <folder> <number of tests> : photographs the real app and builds the pictures for Upwork and Fiverr.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [folder, tests] = process.argv.slice(2), HERE = path.dirname(fileURLToPath(import.meta.url)), PORT = 9344, APP = "http://127.0.0.1:8002";
const shots = path.join(HERE, "shots"); fs.mkdirSync(shots, { recursive: true }); fs.mkdirSync(folder, { recursive: true });
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
const browser = spawn(chrome, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(process.env.TEMP, "clinic-pictures-"))}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let page; for (let i = 0; i < 60 && !page; i += 1) { await wait(250); page = (await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json(), () => [])).find((p) => p.type === "page"); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((done) => { socket.onopen = done; });
let id = 0; const open = {}; socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) open[m.id](m.result ?? m); };
const send = (method, params = {}) => new Promise((done) => { open[++id] = done; socket.send(JSON.stringify({ id, method, params })); });
const run = async (code) => { const r = await send("Runtime.evaluate", { expression: `(async()=>{const $=s=>document.querySelector(s),w=ms=>new Promise(r=>setTimeout(r,ms)),say=async t=>{$('#words').value=t;$('#say').requestSubmit();await w(500);while($('#log .dots'))await w(150);await w(900)};${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const size = (width, height, deviceScaleFactor, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile });
const go = async (url, ms = 2500) => { await send("Page.navigate", { url }); await wait(ms); };
const photo = async (file, clip) => { const r = await send("Page.captureScreenshot", { format: "png", clip: clip && { ...clip, scale: 1 } }); fs.writeFileSync(file, Buffer.from(r.data, "base64")); };
const place = (selector, extra = "") => run(`const b=$('${selector}').getBoundingClientRect();return {x:b.left,y:b.top+scrollY,width:b.width,height:b.height${extra}}`);
await send("Page.enable");

const tidy = (more = "") => run(`const s=document.createElement('style');s.textContent='.bar{visibility:hidden}input[name=phone]{-webkit-text-security:disc}.chat{height:auto!important;min-height:0!important}.log{min-height:${more || "300px"}}';document.head.append(s)`);
await size(1280, 860, 2); await go(APP);
await run(`document.querySelectorAll('[data-day]')[1].click();document.querySelector('[data-kind=cleaning]').click();await w(700);const t=[...document.querySelectorAll('#arch .tooth[tabindex]')];t[Math.floor(t.length*.7)].dispatchEvent(new MouseEvent('click',{bubbles:true}));await w(1300);const s=document.createElement('style');s.id='bare';s.textContent='html,body{background:none!important}.air,.bar,.lamp{display:none!important}';document.head.append(s)`);
await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
{ const jaw = await place(".jaw"); await photo(path.join(shots, "jaw.png"), { x: jaw.x - 50, y: jaw.y - 40, width: jaw.width + 100, height: jaw.height + 60 }); }
await send("Emulation.setDefaultBackgroundColorOverride"); await run("$('#bare').remove()"); await tidy();
await run(`document.documentElement.style.scrollBehavior='auto';document.querySelectorAll('[data-day]')[1].click();document.querySelector('[data-kind=cleaning]').click();$('#ask').scrollIntoView();await w(800);$('.log').firstChild.remove();$('.log').firstChild.remove();await say('Can I come Tuesday after 3 for a cleaning?');await w(600)`);
await photo(path.join(shots, "chat.png"), await run("const c=$('#ask .chat').getBoundingClientRect(),l=$('#log').lastElementChild.getBoundingClientRect();return {x:c.left,y:c.top+scrollY,width:c.width,height:l.bottom-c.top+26}"));
await run(`document.querySelectorAll('#log [data-day]')[0].click();await w(1500);$('#take').click();await w(300);$('#demo').click();$('#confirm').click();await w(4500);$('#ticket').scrollIntoView();await w(2500)`);
await photo(path.join(shots, "board.png"), await place(".board"));
await tidy('440px');
await run(`$('#ask').scrollIntoView();await w(500);$('.log').replaceChildren();$('#words').value='My gum is swollen. Which medicine should I take?';$('#say').requestSubmit();await w(4600)`);
await photo(path.join(shots, "hand-over.png"), await run("const s=$('#ask').getBoundingClientRect(),c=$('#ask .chat').getBoundingClientRect();return {x:s.left+36,y:c.top+scrollY-16,width:s.width-72,height:(s.width-72)*.535}"));

await size(390, 844, 2.5, true); await go(APP); await run(`const s=document.createElement('style');s.textContent='input[name=phone]{-webkit-text-security:disc}';document.head.append(s)`);
await run(`document.documentElement.style.scrollBehavior='auto';await w(300);document.querySelectorAll('[data-day]')[2].click();await w(700);$('#take').click();$('#demo').click();await w(600);$('#sheet').scrollIntoView({block:'center'});await w(900)`); await photo(path.join(shots, "phone-sheet.png"));
await run(`$('#ticket').scrollIntoView();await w(2200)`); await photo(path.join(shots, "phone-ticket.png"));

for (let n = 1; n <= 5; n += 1) for (const [name, wide, width, height] of [["upwork", "", 1000, 750], ["fiverr", "&wide=1", 1280, 769]]) {
  if (name === "fiverr" && n > 3) continue;
  await size(width, height, name === "upwork" ? 2 : 1); await go(`${APP}/studio/pictures.html?n=${n}&tests=${tests}${wide}`, 1500);
  await run("await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))"); await photo(path.join(folder, `${name}-${n}.png`));
}
console.log("done"); socket.close(); browser.kill(); setTimeout(() => process.exit(0), 300);
