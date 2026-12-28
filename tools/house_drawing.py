"""Generate the two A3 plates using the unmodified Dusk survey and matching contract."""
from house_geometry import (OUT, ROOT, walls, perimeter, load, axis, window, profile,
                            facades, verify, spans, trace, flat, outline)
from house_sheet import Sheet, ink, muted, red, blue, white, teal, light, paper
from house_geometry import e, m
import hashlib
import json
import math
import numpy as np

WINS=[]
for key in facades+['FarmhouseFront']:
    a,u,v=axis(key)
    depth=-6 if key in ('Hearth_room','East_wall','FarmhouseFront') else 6
    gaps=[window(key)] if key!='FarmhouseFront' else [(x,y,h,b) for x,y,z,h in profile(key)
        for p,q,b,t in profile(key) if (x,y)==(p,q) and b-h>20]
    for start,end,low,high in gaps:
        WINS.append((a+u*start+v*depth,a+u*end+v*depth,low,high))
HINGE=np.array([1044.,1351.])
AXIS=np.array([.907959,-.419058])
def pivot(o,u):
    return lambda x,y:o+x*u+y*np.array([-u[1],u[0]])
def panel(i):
    x,y,p,q,d=walls[i]
    length=math.hypot(p-x,q-y)
    u=np.array([p-x,q-y])/length
    return pivot(np.array([x,y]),u),length,length/2+d

def loose_items(ln,tag):
    sx,sy=e['dresser']['plan'][:2]
    a,u,v=axis('Store_shelves')
    fold=pivot(np.array([sx,sy]),u)
    ln([fold(-10.5,-7.425),fold(10.5,-7.425),fold(10.5,7.425),fold(-10.5,7.425)],teal,.3,white,closed=True)
    ln([(sx,sy),(sx+12,sy+40),(sx+37,sy+40)],teal,.23)
    tag((sx+49,sy+40),'图纸',2.87,teal)
    x,y,u,v=e['rack']['sites'][:4]
    rack=pivot(np.array([x,y]),np.array([u,v]))
    left,near,right,far,_=e['rack']['bounds']
    ln([rack(left,near),rack(right,near),rack(right,far),rack(left,far)],teal,.32,white,closed=True)
    ln([rack(left,0),rack(right,0)],teal,.22)
    ln([rack(right,0),(363,1469),(388,1469)],teal,.23)
    tag((411,1469),'清洁架',2.87,teal)
    tag((224,559),'1400 × 2000',2.9,teal)
    tag((970,430),'800 × 2000',2.9,teal)

def floorplan(D):
    history=D.edition=="H01"
    D.frame(1,'首层平面及门窗定位图','GROUND FLOOR    /    ASSET SURVEY     +     INTERNAL PARTITIONS','1 : 50')
    floor=perimeter()
    def pt(p):
        return np.array([13,9])+np.array(p)*.2
    def ln(points,*args,**kw):
        D.draw([pt(p) for p in points],*args,**kw)
    def tag(p,label,d=3,col=ink):
        D.txt(*pt(p),label,d,col,'center',True,bg=paper)
    def room(x,y,label):
        D.txt(*pt((x,y)),label,3.95,ink,'center',True,bg=white)
    def segment(a,b,d,w,c):
        v=np.array([a[1]-b[1],b[0]-a[0]])
        v=v/np.linalg.norm(v)*d*.5
        ln([a+v,b+v,b-v,a-v],ink,w,c,closed=True)
    ln(floor,muted,.28,'#edf2ef',closed=True)
    for k in flat('Tiled_floor',.8):
        ln(k[:,:2],None,0,'#d1e6e8',closed=True)
    # Model cross sections at several heights, omitting hidden rear elevations.
    details={'Farmhouse_kitchen':[45,69,74,97],'Butcher_block':[25,77,81],'dining':[49,80,85,92],
        'dining_near':[28,44,52],'dining_far':[28,44,52],'dining_west':[28,44,52],'dining_east':[28,44,52],
        'Main_bedroom':[24,52,64],'Second_bedroom':[24,52,64],
        'Water_closet':[15,34,53],'Washstand':[32,71,80],'tea':[20,42,49],
        'sofa':[32,50,70],'desk':[38,79,91],'fireside':[30,48,64],'Store_shelves':[18,72,117],
        'Hearth_room':[64,100],'Office':[30,95],'Wall_by_the_stairs':[30,90],
        'crate':[5,37,66],'Entry_porch':[-15,-8,-3,45],'Cutaway_sill':[10],'Lodge':[3,76,122]}
    if history:
        # Never slice a composite bedroom, loose object or kitchen assortment into
        # the installation record. Only wall profiles and built-ins belong here.
        details={n:details[n] for n in ('Water_closet','Washstand','Entry_porch','Cutaway_sill')}
        # Only the two large triangles of the installed shelf, never the packed items above it.
        deck=flat('Store_shelves',72)
        deck=deck[np.ptp(deck[:,:,:2]@axis("Store_shelves")[1],axis=1)>150]
        assert len(deck)==2
        for edge in outline(deck):ln(edge,teal,.34)
    for n,levels in details.items():
        for k,z in enumerate(levels):
            for pair in trace(n,z):
                if np.linalg.norm(pair[0]-pair[1])>.35:
                    ln(pair,('#607b7b','#728f8e','#8a9b98','#637779')[k],.15 if k==0 else .125)
    for f in ([] if history else ['Main_bedroom','Second_bedroom']):
        for p in outline(flat(f,49)):
            ln(p,teal,.32)
    for n in ['Main_bedroom','North_kitchen','East_wall','Second_bedroom','Bedroom_side','Hearth_room',
              'Office','Wall_by_the_stairs','Store_partition','FarmhouseFront']:
        a,u,v=axis(n)
        mid=-6 if n in ('East_wall','Bedroom_side','Hearth_room','Store_partition','FarmhouseFront') else 6
        faces=profile(n)
        lo=min(r[0] for r in faces);hi=max(r[1] for r in faces)
        segment(a+u*lo+v*mid,a+u*hi+v*mid,12,.22,muted)
    for i,part in enumerate(walls):
        f,l,t=panel(i)
        for x,y in ([(0,t-49),(t+49,l)] if i<3 else [(0,l)]):
            segment(f(x,0),f(y,0),12,.28,ink)
        if i<3:
            for side in [-1,1]:
                ln([f(t+side*42,0),f(t+side*91,0)],white,.47)
                ln([f(t+side*42,-5),f(t+side*42,5)],teal,.45)
                ln([f(t+side*7,0),f(t+side*35,0)],teal,.28)
                ln([f(t+side*26,-4),f(t+side*35,0),f(t+side*26,4)],teal,.27)
            tag(f(t,(-22,24,-25)[i]),'M0'+str(i+1),2.9,teal)
    for i,(a,b,lo,hi) in enumerate(WINS):
        segment(a,b,12,.22,white)
        ln([a,b],blue,.32)
        gap=[(0,-30),(0,-31),(30,-12),(-4,-24),(-4,-26),(12,-21),(-5,32),(0,32),(0,32)][i]
        tag((a+b)/2+gap,'C0'+str(i+1),2.79,blue)
    f,l,t=panel(1)
    ln([f(16,8),f(120,8),f(120,44),f(16,44)],teal,.3,white,closed=True)
    if not history:
        for x in range(4):D.dot(*pt(f(36.5+21*x,27)),1.76,None,teal)
    arc=pivot(HINGE,AXIS)
    segment(arc(0,0),arc(0,-116),4,.35,teal)
    ln([arc(116*math.cos(a),-116*math.sin(a)) for a in np.linspace(0,math.pi/2,40)],teal,.25,None,[1,.7])
    ln([arc(0,0),arc(116,0)],teal,.29)
    for p in (arc(0,0),arc(116,0)):D.dot(*pt(p),.8,teal)
    room(263,735,'01   主卧')
    room(654,496,'02   厨房')
    room(963,558,'03   次卧')
    room(665,769,'04   餐区')
    room(1104,773,'05   公卫')
    room(243,1122,'06   起居室')
    room(932,955,'07   书房区')
    room(260,1433,'08   储藏区')
    room(791,1193,'09   门厅')
    room(1192,1398,'10   门廊')
    tag((1146,1236),'M00',3,teal)
    ln([(818,452),(785,421),(754,421)],teal,.22)
    tag((741,418),'餐具柜',2.68,teal)
    if not history:loose_items(ln,tag)
    for _,x,y,_,_ in spans():
        a,b=pt((x,y))
        D.line(a-1.35,b,a+1.35,b,blue,.22)
        D.line(a,b-1.35,a,b+1.35,blue,.22)
    for i,p in enumerate(floor):
        D.dot(*pt(p),.69,red)
        dx,dy=[(-3,-3),(-3,-5),(0,5),(0,-4),(5,1),(6,2),(-5,1),(-1,6),(-4,0),(1,4),(0,4),(-4,1),(-4,1),(-4,1)][i]
        D.txt(*(pt(p)+[dx,dy]),chr(65+i),2.97,red,'center',True,bg=paper)
    for a,b,k in [(0,1,-10),(1,2,-8),(2,3,-8),(3,4,-10),(4,5,-12),(9,10,-12),(8,9,-12),(10,11,-12)]:
        D.dimension(pt(floor[a]),pt(floor[b]),k,round(10*np.linalg.norm(floor[b]-floor[a])),size=2.68)
    for a,b,y in [(0,4,47.8)]:
        xa,ya=pt(floor[a]); xb,yb=pt(floor[b])
        D.line(xa,ya-5,xa,y,light,.14)
        D.line(xb,yb-9,xb,y,light,.14)
        D.dimension((xa,y+1),(xb,y+1),-1,f'{round(np.ptp(floor[:,0])*10):,}   /   X 向外包'.replace(',', ' '))
    D.dimension((280,pt(floor[1])[1]),(280,pt(floor[10])[1]),.1,f'{round(np.ptp(floor[:,1])*10):,}   /   Y 向外包'.replace(',', ' '))
    for p in floor[1],floor[10]:
        x,y=pt(p);D.line(x+7,y,280,y,light,.13,[2,1.3])
    D.line(39,62,39,79,ink,.36);D.line(39,62,56,62,ink,.36)
    for p in [(39,79),(56,62)]:D.dot(*p,.9)
    D.txt(39,84,'+Y',3,ink,'center',True);D.txt(60,63,'+X',3,ink,bold=True)
    D.txt(39,90,'图面坐标' if history else 'UE 坐标',2.65,muted,'center')
    D.txt(46,78,f'A   ({round(floor[0,0]*10)}, {round(floor[0,1]*10)})',2.7,muted)
    D.title(156,329,119,'测绘范围   /   01')
    D.txt(156,341,'A–N 为木地板基层轮廓。折边按模型原角度绘制。',3.02)
    D.txt(156,347,'M00 为活动门扇。M01–03 为双扇移门。',3.02)
    D.txt(156,353,'C01–09 为网格洞口，启闭方式和玻璃状态待测。',3.02)
    D.txt(156,359,'蓝色十字为测线交点。坐标值及测量范围见 A–02。',3.02)
    D.scale(20,363,20,5)
    D.line(16,368,281,368,light)
    for x,col,a in [(17,ink,'新隔断'),(50,muted,'原墙 / 矮墙'),(97,teal,'门扇及柜架'),(151,blue,'尺寸 / 洞口'),(200,red,'地板折点')]:
        D.line(x,373,x+9,373,col,1.25);D.txt(x+11,374,a,2.96,col,bold=True)
    note='建造存图仅记录固定构造及初装设施，不随入住后的陈设改变。' if history else '室内家具为多高度切线投影，主层无完整天花。详见 A–02。'
    D.txt(16,381,'按 A3 原尺寸打印。平面尺寸单位为毫米，标高单位为米。'+note,2.94,muted)

def schedule(D):
    history=D.edition=="H01"
    D.frame(2,'空间尺寸及门窗详图','ROOM SPANS    /    OPENINGS     +     LEVELS','详见各图')
    def table(x,y,cols,heads,rows,h=8.1,fs=2.94):
        w=sum(cols)
        for i,row in enumerate([heads]+rows):
            top=y+i*h
            D.box(x,top,w,h,ink if i==0 else '#eaf0ef' if i%2 else white,None)
            for j,cell in enumerate(row):
                l=x+sum(cols[:j])
                if j:D.line(l,top,l,top+h,white if i==0 else '#cdd9da',.16)
                D.txt(l+2,top+.65*h,cell,fs if i else 2.76,white if not i else (ink if not j else muted),bold=not i or not j)
        D.line(x,top+h,x+w,top+h,ink,.23)
    D.title(16,47,141,'01   房间与开敞区测线   /   mm')
    D.title(164,47,117,'02   墙身洞口   /   mm')
    rows=[]
    for name,x,y,b,d in spans():
        rows.append([name,f'{x*10} , {y*10}',str(round((b[1][0]-b[0][0])*10)),str(round((d[1][0]-d[0][0])*10))])
    porch=flat('Entry_porch',0).reshape(-1,3)[:,:2]
    rows.append(['10   门廊','板面投影',round(np.ptp(porch@AXIS)*10),
                 round(np.ptp(porch@np.array([-AXIS[1],AXIS[0]]))*10)])
    table(16,57,[45,43,26,27],['图面编号与区域','测线交点   X , Y','X 向跨度','Y 向跨度'],rows,8.05)
    D.txt(16,135,'测线沿世界 X、Y 轴，止于最近墙轴、地板边或储藏柜背面。',2.99,muted)
    D.txt(16,141,'开敞区跨相邻房间，书房向左通起居室。门廊按入口局部轴。',2.99,muted)
    D.txt(16,147,'不规则房间的跨度随测线而变。家具净距需到原图指定位置另量。',2.99,muted)
    rows=[]
    for i,(a,b,lo,hi) in enumerate(WINS):
        room=['主卧','厨房','次卧','炉边','书房','东墙','前墙左','前墙中','前墙右'][i]
        rows.append(['C0'+str(i+1)+'   '+room,round(np.linalg.norm(b-a)*10),round((hi-lo)*10),round(lo*10),round(hi*10)])
    table(164,57,[31,19,19,24,24],['编号与位置','洞宽','洞高','下沿','上沿'],rows,8.05)
    D.txt(164,144,'按网格墙面缺口测算。前墙左右按 A–01 的图面顺序。',2.84,muted)
    D.line(16,154,281,154,light,.25)
    D.title(16,158,265,'03   前墙洞口定位立面   /   1 : 50')
    x=23
    base=216
    start=11.6
    pos=lambda a:x+.2*(a-start)
    end=pos(953.91)
    D.box(x,base-188.8*.2,end-x,(188.8-25.6)*.2,'#e2ebe8',ink,.36)
    D.line(x-2,base,end+2,base,ink,.4)
    D.line(x,base-5.12,x,base,ink,.23);D.line(end,base-5.12,end,base,ink,.23)
    cuts=[start]
    for i,(x0,x1,z0,z1) in enumerate([r for r in profile('FarmhouseFront') if r[2]==25.6 and r[3]==58.4]):
        a,b=pos(x0),pos(x1); cuts.extend([x0,x1])
        D.box(a,base-31.2,b-a,19.52,white,blue,.32)
        D.txt((a+b)/2,base-20.6,'C0'+str(i+7),3,blue,'center',True)
        for u in (a,b):D.line(u,base-31.2,u,base-44,muted,.14)
    cuts.append(953.91)
    for a,b in zip(cuts,cuts[1:]):
        D.dimension((pos(a),base-37.76),(pos(b),base-37.76),-5.6,round((b-a)*10),size=2.65)
    D.dimension((x,base),(end,base),6,'9423  连续墙段')
    for z,v in [(188.8,'+1.888'),(156,'+1.560'),(58.4,'+0.584'),(0,'±0.000')]:
        h=base-.2*z
        D.line(end,h,234,h,muted,.16,[1,.8])
        D.draw([(219,h-2),(221,h),(223,h-2)],muted,.23)
        D.txt(236,h+1,v,2.87,blue,bold=True)
    D.txt(16,230,'仅投影前墙连续墙身和洞口，省略屋面、构架及装饰。标高按主层地板面起算。前墙与基层折线不完全平行。',3.01,muted)
    D.title(16,238,89,'04   双扇移门   /   1 : 25')
    D.title(113,238,168,'门洞定位   /   mm')
    # Closed elevation and fully open plan use the same pocket lengths.
    X=62; B=342; W=19.6
    D.box(X-33,B-81.6,66,81.6,'#e4ece9',ink,.34)
    D.box(X-W,B-79.2,2*W,79.2,white,ink,.37)
    D.line(X,B-79.2,X,B,ink,.28)
    for j in [-1,1]:
        D.line(X+j*2,B-41.8,X+j*2,B-35,teal,1.05)
        D.line(X+j*4,B-45,X+j*15,B-45,teal,.32)
        D.draw([(X+j*12,B-47),(X+j*15,B-45),(X+j*12,B-43)],teal,.35)
    D.line(X-36,B,X+36,B,ink,.48)
    D.dimension((X-W,B-79.2),(X+W,B-79.2),-7,'980')
    D.dimension((X-33,B-79.2),(X-33,B),6.4,'1980')
    D.dimension((X+33,B-81.6),(X+33,B),-6,'2040')
    D.txt(X,348,'合扇立面   /   执手中心高 960',2.87,ink,'center',True)
    for j in [-1,1]:
        D.box(X+(W if j==1 else -39),356,19.4,4.8,ink,None)
        D.box(X+(16.8 if j==1 else -36.4),357.6,19.6,1.6,white,teal,.26)
    D.dimension((X-16.8,358.4),(X+16.8,358.4),7.6,'840  净开')
    D.txt(X,374,'全开平面   /   每扇行程 420',2.87,ink,'center',True)
    rows=[]
    for i,label in enumerate(['M01   主卧','M02   次卧','M03   公卫']):
        f,l,t=panel(i)
        a=f(t,0)
        rows.append([label,str(round(l*10)),round((t-49)*10),round((l-t-49)*10),f'{round(a[0]*10)} , {round(a[1]*10)}'])
    table(113,250,[30,26,26,26,60],['编号与位置','轴段长','前段','后段','门洞中心   X , Y'],rows,7.6)
    D.txt(113,287,'前、后段从各隔断上端沿 +Y 方向计算至洞口两边。墙厚 120，移门厚 40。',2.99,muted)
    D.txt(113,293,'M00 入口扇宽 1160、高 2020，内开 90°。铰点 (10440, 13510)，净宽待测。',2.99,muted)
    D.title(113,301,168,'05   室内外标高与使用限制   /   m')
    table(113,311,[43,33,92],['位置','相对标高','依据'],[
        ['主层木地板','±0.000','木板顶面取整，基层上表面为 -0.016'],
        ['公卫铺砖','+0.008','仅取实际瓷砖覆盖范围'],
        ['门槛 / 门廊板面','+0.005 / ±0.000','过门承托板参数 / 门廊网格'],
        ['室外踏步','逐级下降','-0.024、-0.072、-0.120，庭院行走基准 -0.168'],
        ['层高 / 净高','待测','缺少完整楼面与天花对应面，不能根据墙顶推定']
    ],7.7,2.89)
    D.txt(113,364,'图例    深色为墙与剖切实体，蓝色为测量和定位，青色为活动构件。',2.99,muted)
    D.txt(113,371,'底图    首宅初装存图。隔断上沿不代表房间净高。' if history else '底图    UE Dusk 网格与控制器装配参数。隔断高为模型值，非住宅标准净高。',2.99,muted)
    D.txt(113,378,'用途    宅内维护索引。变动处按现场复尺。' if history else '用途    首宅场景复核。未验证独立客户端，不作为实际建筑施工依据。',2.99,muted)

if __name__=='__main__':
    verify()
    OUT.mkdir(exist_ok=True,parents=True)
    stand=ROOT/'Unreal/Content/Pineveil/Daily/Furniture/Cleaning_Stand.uasset'
    source=dict(meshes={k:[v['sha256'],v['basis']] for k,v in m.items()},
                rack=[e['rack']['sites'][:4],e['rack']['bounds'],hashlib.sha256(stand.read_bytes()).hexdigest()],
                partitions=walls, storage=e['dresser'], chair=e['chair'])
    revision=hashlib.sha256(json.dumps(source,sort_keys=True).encode()).hexdigest()[:7]
    D=Sheet(OUT/'Pineveil-01.pdf',revision)
    floorplan(D)
    D.c.showPage()
    schedule(D)
    D.c.showPage()
    D.c.save()
