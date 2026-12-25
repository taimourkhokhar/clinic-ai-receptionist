// node encode.mjs <folder> <list.json> <movie.mp4> [megabits] [music.wav] : makes an MP4 from pictures. The list says which, in order.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const [folder, list, target, megabits = "6", music] = process.argv.slice(2), PORT = 8011, DEBUG = 9343;
const plan = JSON.stringify({ files: JSON.parse(fs.readFileSync(list, "utf8")), fps: 30, width: 1920, height: 1080, bitrate: Number(megabits) * 1e6, sound: Boolean(music) });
const server = http.createServer((question, answer) => {
  if (question.method === "POST") { const parts = []; question.on("data", (d) => parts.push(d)); question.on("end", () => { fs.writeFileSync(target, Buffer.concat(parts)); answer.end(); }); return; }
  if (question.url === "/sound") { answer.end(fs.readFileSync(music)); return; }
  if (question.url === "/plan") { answer.end(plan); return; }
  if (question.url.startsWith("/pictures/")) { answer.setHeader("Content-Type", "image/jpeg"); answer.end(fs.readFileSync(path.join(folder, path.basename(question.url)))); return; }
  answer.setHeader("Content-Type", "text/html"); answer.end(fs.readFileSync(new URL("encode.html", import.meta.url)));
}).listen(PORT, "127.0.0.1");
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
const browser = spawn(chrome, ["--headless=new", `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${path.resolve(folder, "..", "browser-encode")}`, "--no-first-run", `http://127.0.0.1:${PORT}/`], { stdio: "ignore" });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let page; for (let i = 0; i < 60 && !page; i += 1) { await wait(250); page = (await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json(), () => [])).find((p) => p.url.includes(PORT)); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((done) => { socket.onopen = done; });
let result; socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === "Runtime.exceptionThrown") result = `FAILED ${m.params.exceptionDetails.exception?.description}`; else if (m.result?.result?.value) result = m.result.result.value; };
socket.send('{"id":1,"method":"Runtime.enable"}');
while (!result) { await wait(500); socket.send('{"id":2,"method":"Runtime.evaluate","params":{"expression":"window.result"}}'); }
console.log(result); socket.close(); browser.kill(); server.close(); setTimeout(() => process.exit(0), 300);
