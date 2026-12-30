// Opens the game in a hidden Edge or Chrome and runs a script in it.
// node test/browser.js out.png "<js run in the page, may await>" [query]
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), url = require("url");
const [out, code = "", query = ""] = process.argv.slice(2);
const exe = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(fs.existsSync);
const port = 9300 + Math.floor(Math.random() * 600), profile = fs.mkdtempSync(path.join(os.tmpdir(), "slackwater-"));
const page = url.pathToFileURL(path.join(__dirname, "..", "index.html")).href + query;
const child = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--window-size=1536,960", "--force-device-scale-factor=1", "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(150); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d.result || d.error); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(d.params.entry.text); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1152, height: 648, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: page });
  const run = async (js) => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) errors.push(r.exceptionDetails.exception?.description); return r.result?.value; };
  for (let i = 0; i < 60; i++) { if (await run("return !!(window.SW && SW.ready)")) break; await sleep(100); }
  const value = await run(code);
  if (value !== undefined) console.log(JSON.stringify(value, null, 1));
  await sleep(120);
  if (out && out !== "-") fs.writeFileSync(out, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  console.log(errors.length ? "PAGE ERRORS:\n" + errors.join("\n") : "no page errors");
  await send("Browser.close"); process.exitCode = errors.length ? 1 : 0;
  await sleep(300); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} process.exit();
})().catch((e) => { console.error(e); child.kill(); process.exit(1); });
