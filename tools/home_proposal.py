"""Compile the fixed N01 proposal and a separate review set. All model units mm."""
import math, json, sys
from pathlib import Path
from reportlab.lib.units import mm
from house_sheet import Sheet,ink,blue,red,teal,light,muted,white,paper

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'Unreal/Content/Python/homestead_n01.json'
OUT=ROOT/'output/pdf'
zones=dict(private='#e5eff6',route='#f5ebd8',wet='#d2ebe8',utility='#e8eedc',public='#f7f4ec')
W,H=420,297
def openings(data):
    walls={k:(orient,a,l,r) for k,orient,a,l,r in data['walls']}
    for k,ref,t,b,*extra in data['doors']+data['windows']:
        axis,n,l,r=walls[ref]
        assert l<t<t+b<r
        yield k,ref,t,b,axis,n,extra

def frame(d,data,num,title,subtitle,scale):
    d.c.setPageSize((W*mm,H*mm))
    d.c.translate(0,(H-420)*mm)
    d.box(0,0,W,H,paper,None)
    d.box(8,7,404,283,None,ink,.55)
    d.box(9,8,402,281,None,ink,.12)
    d.txt(16,17,'雾 松 庄 园    /    首 宅 新 建 方 案      +      '+data['house']+'    ·    '+(data['edition']+' R'+str(data['revision'])),3.2,teal,bold=True)
    d.txt(16,28,title,6.9,ink,bold=True)
    d.txt(16,34,subtitle,2.95,muted)
    d.txt(404,22,'S–0'+str(num),8.7,blue,'end',True)
    d.txt(404,33,'装配校核    /    设计尺寸    ·    非实测',3.8,red,'end',True)
    d.line(15,38,405,38,ink,.4)
    d.box(15,269,390,14,white,ink,.3)
    for x in [104,222,291,362]: d.line(x,269,x,283,ink,.25)
    for x,t,b in [(19,'项目  /  PROJECT','雾松庄园   ·   三卧两卫农舍'),(108,'图名  /  DRAWING',title),
                  (226,'比例  /  SCALE',scale),(295,'房屋编号及设计版次',data['house']+'    ·    '+(data['edition']+' R'+str(data['revision']))),(366,'图纸编号','S–0'+str(num))]:
        d.txt(x,274,t,2.32,muted,bold=True)
        d.txt(x,280,b,3.64,ink,bold=True)

def plan(d,data,origin=(41,78),ratio=80,review=False,*,labels=True):
    ox,oy=origin
    def pt(x,y):return (ox+x/ratio,oy+y/ratio)
    def line(p,q,c=ink,w=.2,dash=None):d.line(*pt(*p),*pt(*q),c,w,dash)
    def box(a,b,x,y,fill=None,stroke=ink,w=.23):d.box(*pt(a,b),(x-a)/ratio,(y-b)/ratio,fill,stroke,w)
    def text(x,y,t,s=3,c=ink,bg=None):d.txt(*pt(x,y),t,s,c,'center',True,bg=bg)
    X,Y,T=data['shell']
    box(0,0,X,Y,zones['public'])
    for k,t,x,y,u,v,g in data['zones']:box(x,y,u,v,zones[g],None)
    for name,label in [('porch','有顶前廊'),('stoop','后院平台')]:
        x,y,u,v=data[name]
        box(x,y,u,v,'#f1ebdf',muted)
        for j in range(y+120,v,120):line((x,j),(u,j),'#c3b69d',.105)
        text(x+1280,(y+v)/2+80,label,3,ink,'#f1ebdf')
    x,y,u,v=data['porch']
    for a in data['posts']:box(a-85,v-250,a+85,v-80,ink)
    for key,direction in [('porch',1),('stoop',-1)]:
        a,b=data['steps'][key]
        y=data[key][3 if direction==1 else 1]
        for i in range(3):
            edge=y+i*300*direction
            line((a,edge),(b,edge),muted)
        for x in [a,b]:line((x,y),(x,edge),muted)
    for t,x,y,u,v in data['fixed']:
        box(x,y,u,v,white,muted)
        if t in ('tub','shower','basin','sink'):
            box(x+68,y+68,u-68,v-68,None,muted,.16)
            d.dot(*pt((x+u)/2,(y+v)/2),.34,muted)
            if t=='shower':
                line((x+70,y+70),(u-70,v-70),muted,.13)
                line((x+70,v-70),(u-70,y+70),muted,.13)
        if t=='laundry':
            for j in [300,900]:d.dot(*pt(x+316,y+j),193/ratio,None,muted)
        if t=='range':
            for a in [155,455]:
                for b in [233,707]:d.dot(*pt(x+a,y+b),107/ratio,None,muted)
        if t=='wc':
            box(u-180,y,u,v,None,muted)
            d.dot(*pt(x+241,(y+v)/2),198/ratio,None,muted)
        if t=='shelves':
            line((x,y),(u,v),muted,.12)
            line((x,v),(u,y),muted,.12)
    allholes=list(openings(data))
    for k,axis,c,l,r in data['walls']:
        def p(i,a):return (i,c+a) if axis=='x' else (c+a,i)
        h=(T if k in ('north','west','east','south') else data['partition'])/2
        holes=sorted((a,b,i,extra) for i,key,a,b,_,_,extra in allholes if key==k)
        for a,b,i,extra in holes+[(r,0,None,None)]:
            assert a>=l
            box(*p(l,-h),*p(a,h),ink,ink,.12)
            if not i:continue
            l=a+b
            if i.startswith('C'):
                box(*p(a,-h),*p(l,h),white,blue,.24)
                for z in [-38,38]:line(p(a,z),p(l,z),blue,.15)
                line(p(a+b/2,-h),p(a+b/2,h),blue,.3)
                offset=-360 if k in ('north','west') else 410
                if not review:text(*p(a+b/2,offset),i,2.73,blue,paper)
            else:
                sign,side,_=extra
                if sign:
                    pivot=a if sign>0 else l
                    line(p(pivot,0),p(pivot,b*side),teal,.61)
                    d.draw([pt(*p(pivot+sign*b*math.cos(j*math.pi/50),side*b*math.sin(j*math.pi/50))) for j in range(26)],teal,.205,dash=[.95,.45])
                    line(p(a,0),p(l,0),teal,.16)
                if not review:text(*p(a+b/2,70),i,2.58,teal,white)
    if not labels:return
    centers=[(2300,2320),(1660,5880),(3770,5470),(2270,9250),(6020,1600),(5680,3550),
             (9220,2310),(9070,5100),(7550,8410),(11540,8100),(13040,10860),(13300,6200),
             (15200,2120),(15300,5720),(16100,9380)]
    centers=[(x+(200 if i in (0,1,3) else 400),y) for i,(x,y) in enumerate(centers)]
    for (k,title,x,y,u,v,g),(a,b) in zip(data['zones'],centers,strict=True):
        small=k in ('02','03','11','12','05','06','10')
        label=k+'  '+title if not small else title
        if review:
            if k not in ('03','05','10','12'):text(a,b,title,2.87,muted,zones[g])
        else:
            text(a,b,label,2.72 if k=='02' else 3.15 if small else 4.1,ink,zones[g])
            if k!='11':text(a,b+340,str(u-x)+' × '+str(v-y),2.06 if small or k=='02' else 2.96,muted,zones[g])
    if review:return
    for ticks,y,offset in [([0,4960,7560,12940,X],0,-29.7),([0,4960,11140,12940,14460,X],Y,42.2)]:
        for a,b in zip(ticks,ticks[1:]):d.dimension(pt(a,y),pt(b,y),offset,b-a,size=2.88)
    d.dimension(pt(0,0),pt(X,0),-35,f'{X:,}'.replace(',', ' '),size=3.3)
    for x,ticks in [(0,[0,4660,7260,Y]),(X,[0,4070,7430,Y])]:
        for a,b in zip(ticks,ticks[1:]):d.dimension(pt(x,a),pt(x,b),14 if not x else -16,b-a)
    d.dimension(pt(0,0),pt(0,Y),22,'11 500',size=3.3)
    for x,y,b in [(6800,10090,'±0.000'),(13240,12230,'-0.030')]:
        a,j=pt(x,y)
        d.draw([(a,j),(a-1.5,j-2.4),(a+1.5,j-2.4)],blue,.25,blue,closed=True)
        d.line(a-2,j-2.4,a+14,j-2.4,blue)
        d.txt(a+1,j-3.45,b,2.7,blue)
    d.scale(50,248,1000/ratio,3)
    d.txt(260,249,'前院    /    主入口',3.1,muted,'end',True)
    d.txt(258,61,'后院    /    农务入口',3.1,muted,'end',True)
    d.txt(48,57,'外轮廓及内墙中心线定位    /    mm',2.95,muted)
    d.txt(46,254,'室内净尺寸或开放区控制尺寸',2.86,muted)
def notes(d,data):
    d.line(295,44,295,261,light,.26)
    d.title(301,46,103,'01    /    分翼与归家')
    d.txt(301,62,'三卧两卫  ·  双入口',5.4,ink,bold=True)
    x,y,_=data['shell']
    d.txt(301,70,f'主屋外包   {x/1000:.2f} × {y/1000:.2f} m     /     {x*y/1e6:g} m²',3.65,blue,bold=True)
    d.txt(301,76,'单层围合轮廓面积，前廊与后平台另计。',3.02,muted)
    for i,(key,t) in enumerate([('public','公共起居'),('route','过厅与私廊'),('private','卧室及书房'),('wet','独卫与公卫'),('utility','家务及储藏')]):
        a,b=301+51*(i%2),82+8*(i//2)
        d.box(a,b,10,4.7,zones[key],light,.14)
        d.txt(a+13,b+3.9,t,3.1)
    for i,(title,rows) in enumerate([
        ('02    /    入户先转向',['从南侧前廊入户，右边挂衣，左转进客厅。','玄关的端墙挡住餐桌，客人无需经过灶台。','书房门设在公共一侧，可单独会客。']),
        ('03    /    睡眠与洗浴',['西侧过厅连接父母卧室。主卫只向主卧开门。','东侧走廊净宽 1 400，公卫门与过道口错开。','主角卧室、次卧及公卫从走廊进入，卫浴设高窗。']),
        ('04    /    后门与收纳',['从后院进洗衣换鞋间，先洗手，再进厨房。','餐具放在厨房固定柜。纸质图纸收在储藏室。','清洁工具在家务区单独挂放，远离食品。']),
        ('05    /    设计边界',['图中只画初始结构、门窗及固定设施。','床、沙发、餐桌和个人物品随居住状态变化。','尺寸为游戏设计值，待碰撞、采光及实机复验。'])]):
        y=111+39*i
        d.title(301,y,103,title)
        for j,row in enumerate(rows):d.txt(301,y+14+6.4*j,row,3.24,muted)

def table(d,x,y,sizes,header,rows):
    for n,row in enumerate([header]+rows):
        a=x
        d.box(a,y,sum(sizes),8.1,(ink if not n else white if n%2 else '#eaf1f0'),None)
        for i,(w,value) in enumerate(zip(sizes,row,strict=True)):
            d.txt(a+2,y+5.5,value,3.03,white if not n else ink if i<2 else muted,bold=i==0)
            a+=w
        y+=8.1

def schedule(d,data):
    x,y,th=data['shell']
    h=data['heights']
    d.title(16,48,190,'01    /    门洞与开口')
    d.title(216,48,188,'02    /    外窗')
    doors,windows=[],[]
    for k,w,t,b,axis,c,extra in openings(data):
        p=(t+b/2,c) if axis=='x' else (c,t+b/2)
        xy='%.0f , %.0f'%p
        if k.startswith('M'):
            doors.append((k,extra[2],xy,b,h['door'] if extra[0] else '通高'))
        else:windows.append((k,{'east':'东','west':'西','north':'北','south':'南'}[w],xy,b,*extra))
    table(d,16,60,[22,43,63,31,31],('编号','连接位置','中心 X , Y','洞宽','洞高'),doors)
    table(d,216,60,[21,15,62,30,30,30],('编号','面','中心 X , Y','洞宽','窗台','窗高'),windows)
    d.txt(16,182,'定位原点为主屋西北外角。向东为 +X，向南为 +Y。洞口尺寸不扣框及五金。',3.18,muted)
    d.txt(216,190,'卫浴 C06、C09 为高窗。朝向按方案图设定，落地时再比对场地日照。',3.18,muted)
    d.title(16,197,192,'03    /    前廊入户剖面    ·    1 : 50')
    base=257
    for a,b,z in [(24,71,h['ground']),(89,131,h['porch']),(131,195,0)]:
        d.line(a,base-z/50,b,base-z/50,ink,.62)
    for i in range(3):
        t=71+i*6
        z=base-(h['ground']+(i+1)*140)/50
        d.draw([(t,z+2.8),(t,z),(t+6,z)],ink,.48)
    d.line(131,base,131,base-h['door']/50,teal,.65)
    d.box(131-th/100,base-h['ceiling']/50,th/50,(h['ceiling']-h['door'])/50,ink,ink)
    d.line(90,base-h['ceiling']/50,195,base-h['ceiling']/50,ink,.5)
    d.dimension((195,base-h['ceiling']/50),(195,base),-6,h['ceiling'])
    d.dimension((131,base-h['door']/50),(131,base),-13,h['door'])
    for x,t in [(33,'室外 -0.450'),(94,'前廊 -0.030'),(151,'室内 ±0.000')]:d.txt(x,253,t,3.1,blue,bold=True)
    d.title(216,201,188,'04    /    初始建造参数    ·    拟定')
    for i,(k,v) in enumerate([('外墙 / 隔墙',f'{th} / {data["partition"]} mm'),('净高 / 层高','2 850 mm  /  单层，屋架与屋面做法待定'),('前廊 / 后平台','6 700 × 2 100  /  2 560 × 1 400 mm'),('前院至廊面','三级踏步，每级高 140、进深 300 mm'),('门槛与收口','门槛高差 30 mm，防水与缓坡节点待细化'),('出图用途','游戏空间设计复核，不能用作实际建筑施工图')]):
        b=218+8*i
        d.txt(216,b,k,3.2,ink,bold=True)
        d.txt(268,b,v,3.2,muted)
        d.line(216,b+2,404,b+2,light,.12)

def build(data,output=OUT):
    if data["phase"]!="proposal" or data["units"]!="mm":
        raise ValueError("expected a proposal in millimetres")
    buf=output/(data["house"]+"-"+data["edition"]+".pdf")
    d=Sheet(buf,(data['edition']+' R'+str(data['revision'])))
    d.c.setTitle('雾松庄园 · 首宅新建方案 '+(data['edition']+' R'+str(data['revision'])))
    frame(d,data,1,'首层平面与功能分区','后院朝上    /    北侧家务入口    ·    西侧父母套间    ·    东侧卧室与公卫','1 : 80    /    A3')
    plan(d,data)
    notes(d,data)
    d.c.showPage()
    frame(d,data,2,'门窗定位及入户剖面','尺寸单位 mm，标高单位 m    /    门窗中心按墙厚中线定位','详见各图    /    A3')
    schedule(d,data)
    d.c.showPage()
    d.c.save()
    return buf

if __name__=='__main__':
    data=json.loads(SOURCE.read_text(encoding='utf-8'))
    build(data)
