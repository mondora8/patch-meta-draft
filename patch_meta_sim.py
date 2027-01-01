#!/usr/bin/env python3
"""Reference simulator for Esports Roster & Patch-Meta Draft (all teams and players fictional).
  python3 patch_meta_sim.py feed SEED       print one season feed's hash and patch notes
  python3 patch_meta_sim.py balance N       play N bot leagues and print balance metrics (JSON)
The feed never depends on what managers do: same seed + same version = same season."""
import sys, json, math, hashlib
from collections import defaultdict
from multiprocessing import Pool
VERSION = "feed-1"
P = dict(cap=100000, weeks=10, patch_weeks=[1,4,7,9], captain=2.0, banned_captain=1.25, ban_other=0.20,
  counter_hit=25, counter_partial=10, counter_fail=-8, sub_armband=1.5,
  win=6, upset_slope=1.25, upset_cap=0.5, feed_from=7, feed_pen=-2, slump_ratio=0.5, slump=[0,-5,-10],
  coach_win=8, coach_obj=0.5, coach_meta=3,
  form_move=0.05, form_span=0.5, own_move=0.03, move_cap=0.08, floor=4000, ceil=30000, own_mean=0.10,
  tax=[0.05,0.05,0.10], tax_mid=0.15, window_max=3, stipend=500,
  call_stake=1500, king_pays=2.2, bust_pays=2.2,
  scout_bonus=0.10, scout_max=20, seed_edge=10, catchup=True, taxes=True, actions=True)
ROLES = ["Vanguard","Roamer","Caster","Carry","Support"]
STYLES = ["Dive","Siege","Skirmish","Scaling","Utility"]
# per-match mean kills, deaths, assists, objectives for an average player
BASE = {"Vanguard":(3.0,4.6,6.0,1.5),"Roamer":(3.9,4.0,6.4,1.7),"Caster":(5.0,3.6,5.0,1.0),
        "Carry":(5.6,3.5,4.2,1.3),"Support":(1.4,4.4,9.4,1.1)}
PTS = {"Vanguard":(3,-1,1.5,4),"Roamer":(2.5,-1,1.25,3),"Caster":(3,-1,1,3),
       "Carry":(2.5,-1,1,3),"Support":(3,-1,1.5,3)}           # kill, death, assist, objective
SYSTEMS = {  # how much each patchable game system pushes each style
 "Dash cooldowns":   (1.0,-0.2,0.5,-0.3,0.0), "Tower armor":      (-0.3,-1.0,0.0,0.6,0.2),
 "Jungle bounties":  (0.3,0.0,1.0,-0.4,0.0),  "Late-game items":  (-0.3,0.2,-0.4,1.0,0.0),
 "Shield strength":  (-0.4,0.0,-0.2,0.3,1.0), "Long-range damage":(-0.3,1.0,0.0,0.2,-0.2),
 "Vision tools":     (-0.5,0.2,0.3,0.0,0.8),  "Respawn timers":   (0.6,0.4,0.0,-0.6,-0.2)}
SIZES = {"minor":0.20,"moderate":0.35,"major":0.55}
TEAMS = [("Copper Vultures","Aurelia"),("Lantern Row","Aurelia"),("Ninefold","Aurelia"),
 ("Kessar Ironworks","Kessar"),("Quiet Storm Club","Kessar"),("Redline Abbey","Kessar"),
 ("Marsh Lights","Sunmarsh"),("Tin Crocodiles","Sunmarsh"),("Delta Foragers","Sunmarsh"),
 ("Pell Harbor","Pell Isles"),("Saltglass","Pell Isles"),("Gull & Anchor","Pell Isles")]
REGION = {"Aurelia":0.35,"Kessar":0.25,"Sunmarsh":-0.25,"Pell Isles":-0.35}
UNDERDOG = ("Sunmarsh","Pell Isles")
H1 = ["Bram","Vex","Oro","Kite","Mur","Sable","Tol","Fenn","Jux","Rill","Dax","Wren"]
H2 = ["ix","low","ette","ado","een"]

class Rng:
    """mulberry32, one named stream per purpose, so adding a draw never shifts another stream."""
    def __init__(s, *k): s.a = int.from_bytes(hashlib.sha256("|".join(map(str,k)).encode()).digest()[:4],"big")
    def u(s):
        s.a = (s.a+0x6D2B79F5)&0xFFFFFFFF; t=s.a
        t = ((t^(t>>15))*(t|1))&0xFFFFFFFF
        t ^= (t+(((t^(t>>7))*(t|61))&0xFFFFFFFF))&0xFFFFFFFF
        return ((t^(t>>14))&0xFFFFFFFF)/4294967296
    def n(s,m=0,sd=1): return m+sd*math.sqrt(-2*math.log(1-s.u()))*math.cos(2*math.pi*s.u())
    def pois(s,l):
        L=math.exp(-l);k=0;p=s.u()
        while p>L: k+=1;p*=s.u()
        return k
    def pick(s,x): return x[int(s.u()*len(x))]
    def shuffle(s,x):
        x=list(x)
        for i in range(len(x)-1,0,-1):
            j=int(s.u()*(i+1)); x[i],x[j]=x[j],x[i]
        return x
clamp=lambda x,a,b:max(a,min(b,x))
PAR_A, PAR_B = 1.5, 3.25          # weekly par points = PAR_A + PAR_B * price/1000
COACH_A, COACH_B = -3.0, 2.40
def par(a,price): return (COACH_A+COACH_B*price/1000) if a["role"]=="Coach" else PAR_A+PAR_B*price/1000

def make_feed(seed):
    r=Rng(VERSION,seed,"world"); assets=[]; n=0
    for t,(name,reg) in enumerate(TEAMS):
        ts=REGION[reg]+r.n(0,.30)
        for i,role in enumerate(ROLES):
            sk=ts*.8+r.n(0,.50)
            assets.append(dict(id=n,name=H1[t]+H2[i],role=role,team=t,region=reg,style=r.pick(STYLES),skill=sk)); n+=1
        assets.append(dict(id=n,name="Coach "+H1[(t+5)%12]+"a",role="Coach",team=t,region=reg,style=r.pick(STYLES),skill=ts)); n+=1
    for a in assets:
        z=a["skill"]+r.n(0,.22)
        a["price"]=int(round(clamp(8500+2600*z,5000,13000) if a["role"]=="Coach" else clamp(13500+5600*z,5000,26000),-2))
    patches=[]
    for k,w in enumerate(P["patch_weeks"]):
        q=Rng(VERSION,seed,"patch",k); sysn=q.shuffle(SYSTEMS)[:5]; lines=[]; eff=[0]*5; seen=[0]*5
        for i,s in enumerate(sysn):
            size=["major","major","moderate","moderate","minor"][i]; d=1 if q.u()<.5 else -1
            hid=q.u()+.5
            for j,c in enumerate(SYSTEMS[s]): eff[j]+=d*SIZES[size]*c*hid; seen[j]+=d*SIZES[size]*c
            lines.append(dict(system=s,direction="buff" if d>0 else "nerf",size=size))
        m=sum(eff)/5; ms=sum(seen)/5
        patches.append(dict(name=f"1.{k}",week=w,lines=lines,effect=[round(x-m,4) for x in eff],public=[round(x-ms,4) for x in seen]))
    teams=[[a for a in assets if a["team"]==t] for t in range(12)]
    weeks=[]
    for w in range(1,P["weeks"]+1):
        pt=[p for p in patches if p["week"]<=w][-1]; q=Rng(VERSION,seed,"week",w)
        absent=sorted(a["id"] for a in assets if a["role"]!="Coach" and q.u()<.03)
        e={a["id"]:a["skill"]+pt["effect"][STYLES.index(a["style"])]+q.n(0,.30) for a in assets}
        ms=[]; order=q.shuffle(range(12)); pairs=[(order[i],order[i+1]) for i in range(0,12,2)]
        pairs+=[(order[i],order[(i+3)%12]) for i in range(0,12,2)]
        for A,B in pairs:
            pub=lambda T:sum(a["skill"] for a in teams[T])/6
            tru=lambda T:sum(e[a["id"]] for a in teams[T])/6
            pw=1/(1+math.exp(-2.1*(pub(A)-pub(B)))); tw=1/(1+math.exp(-2.1*(tru(A)-tru(B))))
            win=q.u()<tw; st={}
            for T,won in ((A,win),(B,not win)):
                for a in teams[T]:
                    if a["role"]=="Coach" or a["id"] in absent: continue
                    k,d,s,o=BASE[a["role"]]; x=e[a["id"]]
                    st[a["id"]]=(q.pois(k*math.exp(.30*x)*(1.18 if won else .82)),q.pois(d*math.exp(-.2*x)*(.82 if won else 1.18)),
                                 q.pois(s*math.exp(.22*x)*(1.18 if won else .82)),q.pois(o*math.exp(.25*x)*(1.35 if won else .65)))
            ms.append(dict(a=A,b=B,pA=round(pw,3),winner=A if win else B,stats=st))
        weeks.append(dict(week=w,absent=absent,matches=ms))
    return dict(version=VERSION,seed=str(seed),assets=assets,patches=patches,weeks=weeks)
def feed_hash(f): return hashlib.sha256(json.dumps(f,sort_keys=True,separators=(",",":")).encode()).hexdigest()

def upset(p): return 1+min(P["upset_cap"],max(0,.5-p)*P["upset_slope"])
def match_points(role,s,won,p):
    k,d,a,o=s; wk,wd,wa,wo=PTS[role]
    x=k*wk+d*wd+a*wa+o*wo+P["feed_pen"]*max(0,d-P["feed_from"])
    return (x+P["win"])*upset(p) if won and x+P["win"]>0 else x+(P["win"] if won else 0)
def score_week(f,wk,prices,strikes):
    """base points per asset for the week, before captaincy and sealed actions"""
    A=f["assets"]; pts=defaultdict(float); obj=defaultdict(float)
    for m in wk["matches"]:
        for T,p in ((m["a"],m["pA"]),(m["b"],1-m["pA"])):
            won=m["winner"]==T; ob=0
            for a in A[T*6:T*6+5]:
                if a["id"] in m["stats"]:
                    s=m["stats"][a["id"]]; ob+=s[3]; pts[a["id"]]+=match_points(a["role"],s,won,p)
            pts[T*6+5]+=(P["coach_win"]*upset(p) if won else 0)+P["coach_obj"]*ob
    rel=defaultdict(list)
    for a in A:
        if a["role"]!="Coach" and a["id"] not in wk["absent"]: rel[a["style"]].append(pts[a["id"]]/par(a,prices[a["id"]]))
    ratio={s:(sum(v)/len(v) if v else 0) for s,v in rel.items()}
    top=sorted(ratio,key=ratio.get,reverse=True)[:2]
    for a in A:
        if a["role"]=="Coach":
            if a["style"] in top: pts[a["id"]]+=2*P["coach_meta"]
        elif a["id"] not in wk["absent"]:
            i=a["id"]
            strikes[i]=strikes[i]+1 if pts[i]<P["slump_ratio"]*par(a,prices[i]) else 0
            if strikes[i]: pts[i]+=P["slump"][min(strikes[i],3)-1]
    return dict(pts),ratio

# ---- bot managers: patch = weight on patch notes, form = weight on recent form, thr = points gain needed to trade
BOTS={"Patch reader":dict(patch=1,form=.35,thr=3.5,mid=False,calls="read"),
 "Form chaser":dict(patch=0,form=.8,thr=3.5,mid=False,calls="none"),
 "Balanced":dict(patch=.5,form=.4,thr=4,mid=False,calls="read"),
 "Churner":dict(patch=.5,form=.8,thr=.5,mid=True,calls="none"),
 "Set and forget":dict(patch=.5,form=0,thr=99,mid=False,calls="none"),
 "Stars and scrubs":dict(patch=.5,form=.4,thr=4,mid=False,calls="none",conc=.06),
 "Underdog hunter":dict(patch=.5,form=.4,thr=4,mid=False,calls="none",dog=2.5),
 "Casual":dict(patch=.1,form=.3,thr=5,mid=False,calls="random",noise=4)}
SLOTS=ROLES+["Coach","Bench"]
def league(args):
    seed,names,cu,tx,mode=args; f=make_feed(seed); A=f["assets"]; r=Rng("bots",seed)
    names=r.shuffle(names); N=8; price={a["id"]:float(a["price"]) for a in A}; strikes=defaultdict(int)
    hist=defaultdict(list); own={a["id"]:P["own_mean"] for a in A}; byrole={q:[a for a in A if a["role"]==q] for q in ROLES+["Coach"]}
    players=[a for a in A if a["role"]!="Coach"]
    M=[dict(name=n,b=BOTS[n],bank=float(P["cap"]),sq={},lp=0,tot=0,wk=[],cw=False,tax=0,tr=0,calls=0,taste={a["id"]:r.n(0,BOTS[n].get("noise",1.5)) for a in A}) for n in names]
    def ev(m,a,pat,w):
        b=m["b"]; x=par(a,price[a["id"]]); h=hist[a["id"]][-3:]
        if h and b["form"]: x+=b["form"]*(sum(h)/len(h)-x)*len(h)/(len(h)+1.5)
        g=12 if a["role"]!="Coach" else 4
        x+=b["patch"]*g*pat["public"][STYLES.index(a["style"])]
        if a["region"] in UNDERDOG: x+=b.get("dog",0)
        return x+m["taste"][a["id"]]
    def build(m,budget,pat,w):
        E={a["id"]:ev(m,a,pat,w) for a in A}; conc=m["b"].get("conc",0); best=None; lo,hi=0,6
        for _ in range(18):
            l=(lo+hi)/2; sq={}
            for q in ROLES+["Coach"]:
                sq[q]=max(byrole[q],key=lambda a:E[a["id"]]-l*price[a["id"]]/1000+conc*max(0,price[a["id"]]/1000-17)**2)["id"]
            left=[a for a in players if a["id"] not in sq.values()]
            sq["Bench"]=max(left,key=lambda a:.25*E[a["id"]]-l*price[a["id"]]/1000)["id"]
            if sum(price[i] for i in sq.values())<=budget: best=sq;hi=l
            else: lo=l
        return best
    def value(m): return m["bank"]+sum(price[i] for i in m["sq"].values())
    def table(): return sorted(range(N),key=lambda i:(-M[i]["lp"],-M[i]["tot"]))
    circ=list(range(N)); rounds=[]
    for _ in range(7):
        rounds.append([(circ[i],circ[N-1-i]) for i in range(4)]); circ=[circ[0]]+[circ[-1]]+circ[1:-1]
    log=dict(names=names,infl=[],captain_ban=[],rank4=None,rank3=None,scores=[],margin=[],blow=0,asset=[],kinghit=defaultdict(list),busthit=defaultdict(list))
    calls=[]; stylehist=defaultdict(list); finalists=None; seat=None
    for w in range(1,P["weeks"]+1):
        pat=[p for p in f["patches"] if p["week"]<=w][-1]; window=w in P["patch_weeks"]
        if window and w>1: settle(calls,stylehist,M,log); calls=[]; stylehist=defaultdict(list)
        med=sorted(value(m) for m in M)[3] if w>1 else P["cap"]; tb=table()
        for i,m in enumerate(M):
            b=m["b"]
            if w==1:
                m["sq"]=build(m,P["cap"]-(3000 if b["calls"]!="none" else 1000),pat,w); m["bank"]-=sum(price[x] for x in m["sq"].values())
            else:
                m["bank"]+=P["stipend"]
                if cu and not m["cw"] and w==7 and b["thr"]<99 or (cu and not m["cw"] and w==4 and tb.index(i)>=5 and b["thr"]<99):
                    bud=max(value(m),med); m["sq"]=build(m,bud-2500,pat,w); m["bank"]=bud-sum(price[x] for x in m["sq"].values()); m["cw"]=True
                elif window or b["mid"]:
                    lim=P["window_max"] if window else 1
                    for n in range(lim):
                        t=(P["tax"][n] if window else P["tax_mid"]) if tx else 0; best=(b["thr"],None)
                        for sl,old in m["sq"].items():
                            cash=m["bank"]+price[old]*(1-t); eo=ev(m,A[old],pat,w); wt=.25 if sl=="Bench" else 1
                            for a in (players if sl=="Bench" else byrole[sl]):
                                if a["id"] in m["sq"].values() or price[a["id"]]>cash: continue
                                g=(ev(m,a,pat,w)-eo)*wt
                                if g>best[0]: best=(g,(sl,old,a["id"],t))
                        if not best[1]: break
                        sl,old,new,t=best[1]; m["bank"]+=price[old]*(1-t)-price[new]; m["tax"]+=price[old]*t; m["tr"]+=1; m["sq"][sl]=new
            if window and b["calls"]!="none":
                vec=pat["public"]; kg=max(range(5),key=lambda j:vec[j]) if b["calls"]=="read" else int(r.u()*5)
                bg=min(range(5),key=lambda j:vec[j]) if b["calls"]=="read" else int(r.u()*5)
                for kind,kg in (("king",kg),("bust",bg)):
                    if m["bank"]>=P["call_stake"]: m["bank"]-=P["call_stake"]; m["calls"]-=P["call_stake"]; calls.append((i,kind,STYLES[kg]))
        pts,ratio=score_week(f,f["weeks"][w-1],price,strikes)
        for s,v in ratio.items(): stylehist[s].append(v)
        absent=set(f["weeks"][w-1]["absent"])
        if w<=7: pr=rounds[w-1]
        elif w==8: pr=[(tb[i],tb[i+1]) for i in (0,2,4,6)]
        elif w==9:
            if cu:
                top=tb[:3]; rest=tb[3:]; seat=max(rest,key=lambda i:sum(M[i]["wk"][4:8])); S=top+[seat]
            else: S=tb[:4]
            log["seats"]=list(S); log["seatrank"]=tb.index(S[3]); o=[i for i in tb if i not in S]; pr=[(S[0],S[3]),(S[1],S[2]),(o[0],o[3]),(o[1],o[2])]
        else: pr=[tuple(finalists)]+[(a,c) for a,c in zip(*[iter([i for i in tb if i not in finalists])]*2)]
        sc=[0]*N; cap=[0]*N; base=[None]*N
        for i,m in enumerate(M):
            order=sorted((m["sq"][q] for q in ROLES),key=lambda x:-ev(m,A[x],pat,w)); cap[i]=order[0] if r.u()<.6 else order[1]
        for x,y in pr:
            act={}
            for me,ri in ((x,y),(y,x)):
                if not P["actions"]: act[me]=None; continue
                g=sorted((M[ri]["sq"][q] for q in ROLES),key=lambda z:-ev(M[me],A[z],pat,w)); tgt=g[0] if r.u()<.6 else g[1]
                mine=M[me]["sq"][A[tgt]["role"]]
                act[me]=("counter" if mine!=tgt and ev(M[me],A[mine],pat,w)>ev(M[me],A[tgt],pat,w) else "ban",tgt,mine)
            for me,ri in ((x,y),(y,x)):
                m=M[me]; st=[m["sq"][q] for q in ROLES]; c=cap[me]; mult=P["captain"]; an=act[ri]; tot=0; dogp=0
                if c in absent:
                    al=[z for z in st if z not in absent]; c=max(al,key=lambda z:price[z]) if al else None; mult=P["sub_armband"]
                banned=bool(an and an[0]=="ban" and an[1]==cap[me])
                if an: log["captain_ban"].append(an[1]==cap[me])
                if banned: mult=min(mult,P["banned_captain"])
                sub=False
                for z in st:
                    if z in absent:
                        if not sub and m["sq"]["Bench"] not in absent: v=pts.get(m["sq"]["Bench"],0); sub=True; reg=A[m["sq"]["Bench"]]["region"]
                        else: continue
                    else:
                        v=pts.get(z,0); reg=A[z]["region"]
                        if an and an[0]=="ban" and an[1]==z and not banned: v*=1-P["ban_other"]
                        if z==c: v*=mult
                    tot+=v; dogp+=v if reg in UNDERDOG else 0
                tot+=pts.get(m["sq"]["Coach"],0)
                if cu and 1<w<=10 and tb.index(me)>=5: tot+=min(P["scout_max"],P["scout_bonus"]*max(0,dogp))
                ma=act[me]
                if ma and ma[0]=="counter":
                    bt=pts.get(ma[2],0)>pts.get(ma[1],0); tot+=(P["counter_hit"] if ma[1]==cap[ri] else P["counter_partial"]) if bt else P["counter_fail"]
                sc[me]=tot
        if w==9: finalists=[]
        for x,y in pr:
            log["margin"].append(abs(sc[x]-sc[y])); a,bb=sc[x],sc[y]
            if w>=9 and x in log["seats"] and y in log["seats"]:
                hi=x if log["seats"].index(x)<log["seats"].index(y) else y
                a+=P["seed_edge"]*(hi==x); bb+=P["seed_edge"]*(hi==y); wn=x if a>=bb else y
                if w==9: finalists.append(wn)
                elif pr[0]==(x,y): log["champ"]=wn
            if w<=8:
                if abs(a-bb)<1: M[x]["lp"]+=1; M[y]["lp"]+=1
                else: M[x if a>bb else y]["lp"]+=3
        for i in sorted(range(N),key=lambda i:-sc[i])[:4]:
            if w<=8: M[i]["lp"]+=1
        for i in range(N): M[i]["tot"]+=sc[i]; M[i]["wk"].append(sc[i])
        log["scores"]+=sc
        if w==3: log["rank3"]=table()
        if w==4: log["rank4"]=table()
        if w==6: log["rank6"]=table()
        # public crowd: seeded managers approximated by a softmax on value signals, blended with this league
        for a in A:
            if a["id"] not in absent: hist[a["id"]].append(pts.get(a["id"],0)); log["asset"].append((a["role"],a["price"],pts.get(a["id"],0),w))
        newown={}
        for q,g in byrole.items():
            z={a["id"]:math.exp(clamp((sum(hist[a["id"]][-3:])/max(1,len(hist[a["id"]][-3:]))-par(a,price[a["id"]]))/12+1.2*pat["public"][STYLES.index(a["style"])],-3,3)) for a in g}
            T=sum(z.values())
            for a in g:
                lg=sum(a["id"] in m["sq"].values() for m in M)/N
                newown[a["id"]]=.9*(.6*own[a["id"]]/P["own_mean"]*P["own_mean"]+.4*1.1*z[a["id"]]/T)+.1*lg
        for a in A:
            i=a["id"]; h=hist[i][-3:]
            if not h: own[i]=newown[i]; continue
            wts=[.2,.3,.5][-len(h):]; form=sum(x*y for x,y in zip(h,wts))/sum(wts); pa=par(a,price[i])
            mv=price_move(form,pa,newown[i],own[i])
            price[i]=clamp(round(price[i]*(1+mv),-2),P["floor"],P["ceil"]); own[i]=newown[i]
        log["infl"].append(sum(price.values())/sum(a["price"] for a in A))
    settle(calls,stylehist,M,log)
    log.update(final=[dict(name=m["name"],lp=m["lp"],tot=m["tot"],tax=m["tax"],tr=m["tr"],calls=m["calls"],value=value(m),wk=m["wk"]) for m in M],rank8=None)
    log["kinghit"]=dict(log["kinghit"]); log["busthit"]=dict(log["busthit"])
    return log
def price_move(form,pa,own,prev):
    f=P["form_move"]*clamp((form/pa-1)/P["form_span"],-1,1)
    o=P["own_move"]*clamp(.5*(own-P["own_mean"])/.20+.5*(own-prev)/.10,-1,1)
    return clamp(f+o,-P["move_cap"],P["move_cap"])
def settle(calls,sh,M,log):
    if not sh: return
    av={s:sum(v)/len(v) for s,v in sh.items()}; king=max(av,key=av.get); bust=min(av,key=av.get)
    for i,k,s in calls:
        hit=s==(king if k=="king" else bust)
        log[k+"hit"].setdefault(M[i]["name"],[]).append(hit)
        if hit: x=P["call_stake"]*(P["king_pays"] if k=="king" else P["bust_pays"]); M[i]["bank"]+=x; M[i]["calls"]+=x
def summarize(L):
    n=len(L); mean=lambda x:sum(x)/max(1,len(x)); o={"leagues":n}
    T=defaultdict(lambda:defaultdict(list))
    for l in L:
        for i,m in enumerate(l["final"]):
            t=T[m["name"]]; t["title"].append(l["champ"]==i); t["playoffs"].append(i in l["seats"]); t["pts"].append(m["tot"]/10)
            for k in ("tax","tr","calls","value"): t[k].append(m[k])
    o["strategies"]={k:{a:round(mean(b),3) for a,b in v.items()} for k,v in sorted(T.items(),key=lambda x:-mean(x[1]["title"]))}
    for w in (3,4,6):
        R=f"rank{w}"; o[f"title_by_rank_w{w}"]=[round(mean([l["champ"]==l[R][j] for l in L]),3) for j in range(8)]
        o[f"playoff_by_rank_w{w}"]=[round(mean([l[R][j] in l["seats"] for l in L]),3) for j in range(8)]
    s=sorted(x for l in L for x in l["scores"]); mg=sorted(x for l in L for x in l["margin"])
    o["score_p10_50_90"]=[round(s[int(len(s)*q)],1) for q in (.1,.5,.9)]; o["margin_median"]=round(mg[len(mg)//2],1)
    o["price_index_by_week"]=[round(mean([l["infl"][w] for l in L]),3) for w in range(10)]
    o["captain_called"]=round(mean([x for l in L for x in l["captain_ban"]]),3)
    o["king_hit"]={k:round(mean([x for l in L for x in l["kinghit"].get(k,[])]),3) for k in BOTS}; o["bust_hit"]={k:round(mean([x for l in L for x in l["busthit"].get(k,[])]),3) for k in BOTS}
    return o
def run(n,names=None,cu=True,tx=True,start=0):
    names=names or list(BOTS)
    with Pool() as p: return p.map(league,[(f"s{start+i}",names,cu,tx,0) for i in range(n)],chunksize=8)
if __name__=="__main__":
    if sys.argv[1]=="feed":
        f=make_feed(sys.argv[2]); print("hash",feed_hash(f)); [print(p["name"],p["lines"],dict(zip(STYLES,p["effect"]))) for p in f["patches"]]
    else: print(json.dumps(summarize(run(int(sys.argv[2]))),indent=1))
