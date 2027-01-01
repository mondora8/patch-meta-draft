// Moves a season between two devices with a save code. [SITE=https://...] node test_save.js
const {chromium}=require("playwright"),path=require("path"),A=require("assert");
const url=process.env.SITE||"file://"+path.join(__dirname,"game/index.html");
(async()=>{const b=await chromium.launch(),dev=async()=>{const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async()=>{throw 1}}}));const p=await c.newPage();await p.goto(url);return p};
const a=await dev(),z=await dev(),plans=p=>p.evaluate(()=>localStorage["patch-meta.solo.1"]&&JSON.stringify(JSON.parse(localStorage["patch-meta.solo.1"]).plans));
await a.fill("#nm","Zoé");await a.fill("#sd","demo-001");await a.click("#begin");await a.click("#fill");await a.click("#lock");await a.locator('[data-act=cap]').first().click();await a.locator('[data-act=target]').first().click();await a.click("#lock");await a.click("#tab-week");await a.click("#next");
await a.click("#tab-rules");await a.click("#copy");const code=(await a.locator("#copied").textContent()).trim();A(code.length>40,"no code shown");
await z.click("summary:has-text('Load a save code')");await z.fill("#cd",code.slice(0,-20));await z.click("#import");A.match(await z.locator("#cderr").textContent(),/did not work/);
await z.fill("#cd",code);await z.click("#import");await z.waitForSelector("#tab-week");
A.equal(await plans(z),await plans(a));A(await plans(a));
for(const t of["week","league"]){await a.click("#tab-"+t);await z.click("#tab-"+t);A.equal(await z.locator("#app").innerText(),await a.locator("#app").innerText())}
console.log("save code ok, broken code refused");await b.close()})().catch(e=>{console.error("FAILED",e.message);process.exit(1)});
