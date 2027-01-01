// Plays a whole season through the real page. [SITE=https://...] node test_ui.js <width> <scheme> <outdir>
const {chromium}=require("playwright"),http=require("http"),fs=require("fs"),path=require("path"),A=require("assert");
const [,,W="390",scheme="light",out="/tmp"]=process.argv;
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(__dirname,"game",q.url==="/"?"index.html":q.url.slice(1));fs.existsSync(f)?(r.setHeader("content-type",f.endsWith("js")?"text/javascript":"text/html"),r.end(fs.readFileSync(f))):(r.statusCode=404,r.end())}).listen(0);
const b=await chromium.launch(),p=await b.newPage({viewport:{width:+W,height:W<600?844:900},colorScheme:scheme}),errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("dialog",()=>errs.push("dialog"));
const url=process.env.SITE||`http://localhost:${srv.address().port}/`,wide=async n=>A.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,"sideways scroll: "+n),shot=(n,full)=>p.screenshot({path:`${out}/${W}-${scheme}-${n}.png`,fullPage:!!full});
await p.goto(url);await p.waitForTimeout(400);await shot("start");await wide("start");
await p.fill("#nm","<b>Zo&\"");await p.fill("#sd","demo-001");await p.click("#begin");
A(await p.locator("#lock").isDisabled());await p.click("#slot-Vanguard");await wide("market");await shot("market");
await p.locator("#mk button:not([disabled])").nth(4).click();A.match(await p.locator("h2").first().textContent(),/Roamer/);
await p.click("#tab-week");await p.click("#fill");await wide("draft");await shot("draft",1);await p.click("#lock");
let counters=0,wild=false,trades=0;
for(let w=1;w<=10;w++){
 if(w===3){await p.reload();await p.click("#resume")}
 if(w===4&&await p.locator("#wild").count()){await p.click("#wild");wild=true;await p.click("#slot-Carry");const c=p.locator("#mk button:not([disabled])");if(await c.count())await c.last().click();else await p.click("#tab-week")}
 else if(w>1){await p.click("#slot-Caster");const c=p.locator("#mk button:not([disabled])");if(await c.count()){await c.nth(Math.min(3,await c.count()-1)).click();trades++}else await p.click("#tab-week");if(w===5){await p.click("#undo");A(await p.locator("#undo").isDisabled())}}
 await p.locator('[data-act=cap]').nth(w%5).click();await p.locator('[data-act=target]').nth(w%5).click();
 if(w%2&&!(await p.locator("#m-counter").isDisabled())){await p.click("#m-counter");counters++}
 if([1,4,7,9].includes(w)){const bank=+(await p.locator("#bar b").textContent()).replace(/\D/g,"");if(bank>=3000){await p.click("#king-Siege");await p.click("#bust-Dive")}}
 await wide("week "+w);if(w===1||w===4)await shot("week"+w,1);
 A(!(await p.locator("#lock").isDisabled()),"blocked: "+await p.locator("#need").textContent());await p.click("#lock");await p.waitForTimeout(w===1||w===10?2600:50);await wide("result "+w);if(w===1)await shot("result",1);
 if(w===4)for(const t of["market","patch","league","rules"]){await p.click("#tab-"+t);await wide(t);if(t!=="market")await shot(t,1)}
 await p.click("#tab-week");await p.click("#next");}
A.match(await p.locator("h2").first().textContent(),/champion|title/);await shot("end",1);
A.equal(await p.locator("b b").count(),0);A.deepEqual(errs,[]);
const d=await p.evaluate(()=>({s:JSON.parse(localStorage["patch-meta.solo.1"]).plans.length,h:JSON.parse(localStorage["patch-meta.history.1"]).length}));A.deepEqual(d,{s:10,h:1});
const small=await p.evaluate(()=>[...document.querySelectorAll("button")].filter(x=>x.offsetHeight&&x.offsetHeight<36).length);A.equal(small,0);
console.log(W,scheme,"full season ok",{counters,wild,trades});await b.close();srv.close()})().catch(e=>{console.error(W,scheme,"FAILED",e.message);process.exit(1)});
