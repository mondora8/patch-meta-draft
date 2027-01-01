// Plays seasons with a computer in the human seat and checks the rules every week. node test_engine.js [n] [offset]
const E=require("./game/engine.js"),A=require("assert"),n=+process.argv[2]||100,off=+process.argv[3]||0,T={};
A.equal(E.sha256("abc"),require("crypto").createHash("sha256").update("abc").digest("hex"));A.equal(E.sha256("é".repeat(99)),require("crypto").createHash("sha256").update("é".repeat(99)).digest("hex"));
let capHit=0,moves=0,replays=0;
for(let s=off;s<off+n;s++){const k=Object.keys(E.BOTS)[s%7],G=E.newSeason("t"+s,"Test",k);
 while(!G.over){const r=E.lockWeek(G);for(const [i,m] of G.M.entries()){A(m.bank>=0,"bank");A.equal(new Set(Object.values(m.sq)).size,7);A(Number.isInteger(m.bank),"whole coins "+m.bank);A(Number.isFinite(r.teams[i].total))}
  A.equal(new Set(r.pairs.flat()).size,8);capHit+=r.teams.filter(t=>t.verdict.hit).length;moves+=8;G.price.forEach((p,i)=>A(p>=4000&&p<=30000&&Math.abs(p/G.prevPrice[i]-1)<.0925))}
 A.deepEqual([...G.place].sort(),[0,1,2,3,4,5,6,7]);A.equal(G.M.reduce((x,m)=>x+m.w+m.l+m.d,0),80);
 if(s%10===0){const H=E.newSeason("t"+s,"Test"),B=E.newSeason("t"+s,"Test"),plans=G.log.map(l=>l.plans[0]);B.M[0].taste=G.M[0].taste;let ok=true;
  for(const p of plans)try{E.lockWeek(H,p)}catch(e){A.fail(e)}
  if(ok){A.deepEqual(H.M.map(m=>[m.tot,m.bank,m.lp]),G.M.map(m=>[m.tot,m.bank,m.lp]));const again=E.replay({seed:"t"+s,name:"Test",plans});A.deepEqual(again.price,H.price);A.deepEqual(again.M.map(m=>[m.tot,m.bank]),H.M.map(m=>[m.tot,m.bank]));replays++}}
 G.M.forEach((m,i)=>{const t=T[m.bot]||={n:0,title:0,seat:0,pts:0,bank:0};t.n++;t.title+=G.champion===i;t.seat+=G.seats.includes(i);t.pts+=m.tot/10})}
console.log(JSON.stringify({seasons:n,replays,captainCalled:+(capHit/moves).toFixed(3),T:Object.fromEntries(Object.entries(T).map(([k,t])=>[k,[t.n,+(t.title/t.n).toFixed(3),+(t.seat/t.n).toFixed(3),Math.round(t.pts/t.n)]]))}));

// Cheating attempts must be refused
{const G=E.newSeason("x","T"),d=E.suggestDraft(G,97000),no=(f,re)=>A.throws(f,re);
 no(()=>E.lockWeek(G,{sq:d,cap:999}),/captain/);no(()=>E.confirmDraft(G,d),/already/);
 const pool=G.feed.assets.filter(a=>a.role==="Carry"&&!Object.values(d).includes(a.id)),alt=pool[0].id;
 no(()=>E.lockWeek(G,{sq:{...d,Carry:alt},cap:alt}),/draft is locked/);
 E.lockWeek(G,{sq:d,cap:d.Carry});const free={...d};
 A.equal(E.check(G,0,{sq:free}).tax,0);const two={...d,Carry:alt,Caster:G.feed.assets.find(a=>a.role==="Caster"&&!Object.values(d).includes(a.id)).id};
 A(E.check(G,0,{sq:two}).errs.some(e=>/Only 1 emergency/.test(e)));A(E.check(G,0,{sq:d,wild:true}).errs.length);
 A(E.check(G,0,{sq:{...d,Bench:d.Carry}}).errs.some(e=>/only one slot/.test(e)));A(E.check(G,0,{sq:{...d,Carry:d.Caster}}).errs.length);
 A.equal(E.check(G,0,{sq:d,king:"Dive"}).stake,0);}
console.log("refusals ok");