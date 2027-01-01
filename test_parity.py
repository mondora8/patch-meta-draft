"""The JavaScript feed and scoring must match the Python reference on 300 seeds (numbers within 1e-9)."""
import json,os,subprocess
from collections import defaultdict
import patch_meta_sim as S
here=os.path.dirname(os.path.abspath(__file__))
js=json.loads(subprocess.check_output(["node","-e",'''const E=require("./game/engine.js");console.log(JSON.stringify(Array.from({length:300},(_,s)=>{
const f=E.makeFeed("p"+s),st=f.assets.map(()=>0),pr=f.assets.map(a=>a.price);return {f,pts:f.weeks.map(w=>E.scoreWeek(f,w,pr,st).pts)}})))'''],cwd=here))
def diff(a,b,p=""):
    if isinstance(a,dict):
        for k in a: yield from diff(a[k],b[str(k)],f"{p}.{k}")
    elif isinstance(a,(list,tuple)):
        if len(a)!=len(b): yield p
        else:
            for i,(x,y) in enumerate(zip(a,b)): yield from diff(x,y,f"{p}[{i}]")
    elif isinstance(a,(int,float)) and not isinstance(a,bool):
        if abs(a-b)>1e-9: yield (p,a,b)
    elif a!=b: yield (p,a,b)
bad=0
for s in range(300):
    f=S.make_feed(f"p{s}"); st=defaultdict(int); pr={a["id"]:a["price"] for a in f["assets"]}
    pts=[[S_.get(i,0) for i in range(72)] for S_ in (S.score_week(f,w,pr,st)[0] for w in f["weeks"])]
    d=list(diff(f,js[s]["f"]))+list(diff(pts,js[s]["pts"]))
    if d: bad+=1; print(s,len(d),d[:3])
print("seeds differing:",bad,"of 300"); raise SystemExit(bad>0)
