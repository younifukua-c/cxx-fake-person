import json, re, math, sys, hashlib
from pathlib import Path
import numpy as np
from collections import Counter

ROOT=Path(__file__).resolve().parents[1]
CODE=ROOT/'Unreal/Source/Pineveil'
OUT=ROOT/'output/pdf'
SOURCE=Path(sys.argv[1])/'survey.json'
SCENE=Path(sys.argv[2])/'scene.json'
s=json.loads(SCENE.read_text(encoding='utf-8'))
e=s['contract']['survey']
m=json.loads(SOURCE.read_text(encoding='utf-8'))
def load(n):
    o=m[n]
    b=np.array(o['basis'])
    p=np.array(o['points'])@(b[1:]-b[0])+b[0]
    if n=='crate':p[:,:2]+=e['dresser']['crate']
    if n=='dining_east':p[:,:2]+=np.array(e['chair']['delta'])+[7.,0]
    if n=='dining_near':p[:,:2]+=[-40,12]
    return p[np.array(o['faces'])]
def readwalls():
    raw=(CODE/'ManorRooms.h').read_text(encoding='utf-8').split('Wall Runs[]=')[1].split('};')[0]
    return [tuple(map(float,[a,b,c,d,f or 0])) for a,b,c,d,f in re.findall(r'\{\{(\d+),(\d+)\},\{(\d+),(\d+)\}(?:,(\d+))?\}',raw)]
walls=readwalls()
def trace(n,level):
    t=load(n)
    t=t[(t[:,:,2].max(axis=1)>level)&(t[:,:,2].min(axis=1)<=level)]
    u=np.roll(t,-1,axis=1)
    mask=(t[:,:,2]>level)!=(u[:,:,2]>level)
    a,b=t[mask],u[mask]
    pts=a+(b-a)*((level-a[:,2])/(b[:,2]-a[:,2]))[:,None]
    return pts[:,:2].reshape((-1,2,2))
def flat(n,z,plane=2):
    t=load(n)
    return t[np.abs(t[:,:,plane]-z).max(axis=1)<.04]
def outline(t):
    edges=Counter()
    for tri in t[:,:,:2].round(2):
        a,b,c=map(tuple,tri)
        for p,q in [(a,b),(b,c),(a,c)]:edges[tuple(sorted([p,q]))]+=1
    return [np.array(k) for k,v in edges.items() if v==1 and k[0]!=k[1]]

def axis(name):
    t=load(name)
    norm=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    size=np.linalg.norm(norm,axis=1)
    i=np.argmax(size*(np.abs(norm[:,2])<.5))
    v=norm[i,:2]/size[i]*np.sign(norm[i,1])
    u=v[::-1]*[1,-1]
    base=(t[i,:,:2]@v).mean()
    c=(t[:,:,:2]@u).min()
    return u*c+v*base,u,v

def perimeter():
    raw=outline(flat("Oak_floor",-1.6))
    assert len(raw)==14
    graph={}
    for a,b in raw:
        graph.setdefault(tuple(a),[]).append(tuple(b))
        graph.setdefault(tuple(b),[]).append(tuple(a))
    start=min(graph)
    pts=[start]
    while len(pts)<14:
        nxt=[p for p in graph[pts[-1]] if p not in pts]
        pts.append(min(nxt,key=lambda p:p[1]))
    assert start in graph[pts[-1]]
    return np.array(pts)

def profile(key):
    a,u,v=axis(key)
    t=load(key)
    x=t[:,:,:2]@u-a@u
    y=t[:,:,:2]@v-a@v
    z=t[:,:,2]
    sel=(np.ptp(y,axis=1)<.05)&(np.abs(y.mean(axis=1))<.1)&(np.ptp(x,axis=1)>15)&(np.ptp(z,axis=1)>8)
    faces={(round(float(r.min()),2),round(float(r.max()),2),round(float(h.min()),2),round(float(h.max()),2)) for r,h in zip(x[sel],z[sel])}
    return sorted(faces)
def window(name):
    faces=profile(name)
    for x,y,z,h in faces:
        for p,q,a,b in faces:
            if abs(x-p)<.1 and abs(y-q)<.1 and a-h>24 and abs(z)<1:
                return x,y,h,a
    raise ValueError(name)
facades=['Main_bedroom','North_kitchen','East_wall','Hearth_room','Office','Wall_by_the_stairs']
def verify():
    assert s['ok'] and not s['render']
    assert len(walls)==11 and len(m)==34
    assert m['Store_partition']['asset'].endswith('/Fitted_Store_partition')
    assert [v['site'] for v in e['plan']]==[1,3,1,0]
    assert e['stacks']==[24,25,26,27,28,29,30,23]
    assert len(e['bay'])==4 and all(step['clear'] for step in e['bay'])
    # Check the full packet footprint in the measured frame of the utility bay.
    a,u,v=axis('Store_shelves')
    x,y,z,tx,ty=e['dresser']['plan']
    assert np.linalg.norm(np.array([x,y])-a-256*u-29*v)<.05
    assert abs(math.hypot(tx-x,ty-y)-43)<.05
    tri=load('Store_shelves')
    rect=np.stack(((tri[:,:,:2]-a)@u,(tri[:,:,:2]-a)@v,tri[:,:,2]),axis=-1)
    contact=rect[(np.abs(rect[:,:,2]-z).max(axis=1)<.02)&(np.ptp(rect[:,:,0],axis=1)>150)]
    assert len(contact)==2
    for X in (245.5,266.5):
        for Y in (21.575,36.425):
            diff=contact[:,:,:2]-[X,Y]
            side=diff[:,:,0]*np.roll(diff[:,:,1],-1,axis=1)-diff[:,:,1]*np.roll(diff[:,:,0],-1,axis=1)
            assert any((r>=0).all() or (r<=0).all() for r in side)
    assert not ((rect.max(axis=1)>[245.5,21.575,z+.01]) &
                (rect.min(axis=1)<[266.5,36.425,z+.4])).all(axis=1).any()
    for key,record in m.items():
        path=ROOT/'Unreal/Content'/(record['asset'][6:]+'.uasset')
        assert hashlib.sha256(path.read_bytes()).hexdigest()==record['sha256'],key
        if key in s['bounds'] and key not in ['dining_east','dining_near','Main_bedroom','Second_bedroom','Store_shelves','Store_partition','crate']:
            p=load(key).reshape(-1,3)
            c,d=np.array(s['bounds'][key])
            assert np.linalg.norm((p.max(0)+p.min(0))*.5-c)<.2,key
    for file,terms in {
        'ManorRooms.h':['HalfGap=49, Travel=42, HalfWall=6, Height=204, Grip=96'],
        'ManorFloor.h':['Hinge{1044,1351}', 'Width=116','Along{.907959f,-.419058f}', 'EastChairOffset=7','NearChairOffset{-40,12}'],
        'ManorDecor.cpp':['Entry::Width,4,202','ApronDepth,6','Center.Y,-2.5'],
        'ManorScreens.cpp':['W.Middle(),0,201,Rooms::HalfGap*2,13,6'],
    }.items():
        raw=(CODE/file).read_text(encoding='utf-8')
        for term in terms: assert term in raw,(file,term)

def segments():
    pad=perimeter()
    runs=[(a,b,'轮廓') for a,b in zip(pad,np.roll(pad,-1,axis=0))]
    for k in ['Main_bedroom','North_kitchen','East_wall','Second_bedroom','Bedroom_side','Hearth_room',
              'Office','Wall_by_the_stairs','Store_partition','FarmhouseFront','Store_shelves']:
        a,u,v=axis(k)
        mid=-6 if k in ('East_wall','Bedroom_side','Hearth_room','Store_partition','FarmhouseFront') else 6
        if k=='Store_shelves':mid=0
        parts=profile(k)
        runs.append((a+u*min(r[0] for r in parts)+v*mid,a+u*max(r[1] for r in parts)+v*mid,k))
    for i,(x,y,u,v,q) in enumerate(walls):
        runs.append((np.array([x,y]),np.array([u,v]),'隔断'+str(i)))
    return runs

def spans():
    runs=segments()
    def hit(x,y,k):
        vals=[]
        for a,b,label in runs:
            if a[1-k]==b[1-k]:continue
            r=([x,y][1-k]-a[1-k])/(b[1-k]-a[1-k])
            if 0<=r<=1:vals.append((round(float(a[k]+r*(b[k]-a[k])),2),label))
        return max(v for v in vals if v[0]<[x,y][k]), min(v for v in vals if v[0]>[x,y][k])
    for label,x,y in [('01   主卧',250,570),('02 / 04   餐厨',720,520),('03   次卧',920,455),
                      ('05   公卫',1100,740),('06 / 09   起居及门厅',245,1150),
                      ('07   书房区',869,1000),('08   储藏区',240,1400)]:
        yield label,x,y,hit(x,y,0),hit(x,y,1)
