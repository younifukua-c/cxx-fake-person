"""Furniture study sheet only. Read the same Dusk survey triangles as the archive."""
import json, math
import numpy as np
import pypdfium2 as pdfium
from pypdf import PdfWriter
import house_geometry as geo
from home_proposal import SOURCE, OUT, Sheet, frame, plan, ink, muted, blue, teal, red, paper, white, light
from home_checks import TRIPS, check, SCENE

# Centre (mm), approximate mesh axis (deg), proposed rotation in the new room.
# Numerical refinement only changes the measurement frame, never the vertex scale.
MESH={k:model for k,model,*_ in SCENE['items']}
LAYOUT={k:(x,y,SCENE['axesCm'][model][0],turn) for k,model,role,x,y,turn,*_ in SCENE['items'] if role in ('Desk','Table','Seat')}
CUTS={'dining':(49,80,85,92),'sofa':(32,50,70),'tea':(20,42,49),'desk':(38,79,91)}
BEDS=[(model[4:],x,y,turn) for _,model,role,x,y,turn,*_ in SCENE['items'] if role=='Bed']
DRAW=450
def rotation(deg):
    r=math.radians(deg)
    return np.array([[math.cos(r),-math.sin(r)],[math.sin(r),math.cos(r)]])

def furniture(key):
    x,y,guess,turn=LAYOUT[key]
    mesh=geo.load(MESH[key]).reshape(-1,3)
    xy=mesh[:,:2]
    def bounds(deg):
        p=xy@rotation(deg)
        return p.min(0),p.max(0)
    def area(deg):
        a,b=bounds(deg)
        return (b-a).prod()
    angle=min(guess+np.arange(-10,11)*.025,key=area)
    lo,hi=bounds(angle)
    centre=(lo+hi)/2
    if key.startswith('dining_') or key=='pcChair':
        back=xy[mesh[:,2]>mesh[:,2].max()-4].mean(0)@rotation(angle)-centre
        assert abs(back[1])>15 and abs(back[0])<4,(key,back)
        if back[1]<0:turn+=180
    def place(p):
        return (p@rotation(angle)-centre)@rotation(-turn)*10+[x,y]
    verts=place(xy)
    bounds_mm=np.r_[np.floor(verts.min(0)),np.ceil(verts.max(0))].astype(int)
    lines=[]
    for z in CUTS.get(key,(28,44,52)):
        for a,b in place(geo.trace(MESH[key],z)):
            if np.linalg.norm(a-b)>4:lines.append([a,b])
    return bounds_mm,lines

def beds():
    for k,x,y,angle in BEDS:
        t=geo.flat(k,49)
        assert len(t)==2
        sides=np.linalg.norm(np.roll(t,-1,axis=1)-t,axis=2)
        w,h=sorted(sides[0])[:2]
        assert abs(h-200)<.01 and min(abs(w-140),abs(w-80))<.01
        r=rotation(angle)
        size=np.abs(r@np.array([w,h]))*5
        box=np.r_[[x,y]-size,[x,y]+size].round().astype(int)
        yield box,np.array([x,y])+r@[0,-800],angle

def inspect(data,items,bedding):
    # Reserve extra width for the bed frame. The source bedroom mesh also
    # contains a wall, so only its real mattress is being reused for this test.
    checks=[(k,np.array(rect)) for k,role,*rect in SCENE['joinery'] if role!='board']
    checks.extend((key,np.array(box)) for key,*box in SCENE["keepClear"])
    for key,(rect,_) in items.items():
        extended=rect.copy()
        if key.startswith('dining_') or key=='pcChair':
            top=key!='pcChair' and rect[1]<LAYOUT['dining'][1]
            extended[1 if top else 3]+=(-DRAW if top else DRAW)
        checks.append((key,extended))
    for i,(rect,_,turn) in enumerate(bedding):
        # The fitted frame extends <=57 mm past each mattress end. Include
        # a further 23 mm for skirting. Quilts extend up to 140 mm sideways.
        pad=np.abs(rotation(turn)@np.array([150,80])).round().astype(int)
        checks.append((f'bed{i}',rect+np.r_[-pad,pad]))
    for i,(name,(x,y,u,v)) in enumerate(checks):
        for other,(a,b,c,d) in checks[:i]+[(k,r) for k,*r in data['fixed']]:
            assert u<=a or c<=x or v<=b or d<=y,(name,other)
        for k,axis,n,start,end in data['walls']:
            r=(data['shell'][2] if k in ('north','south','east','west') else data['partition'])/2
            a,b,c,d=(start,n-r,end,n+r) if axis=='x' else (n-r,start,n+r,end)
            assert u<=a or c<=x or v<=b or d<=y,(name,k)
    check(dict(data,fixed=data['fixed']+[(k,*r) for k,r in checks]),TRIPS+BRANCHES)
    return dict(checks)
BRANCHES=SCENE['trips'][3:]

def study(data,items,bedding,checks,output=OUT):
    pdf=output/'PV-01-N01-fit.pdf'
    d=Sheet(pdf,data['edition'])
    d.c.setTitle('雾松庄园 · N01 陈设与通行校核')
    frame(d,data,4,'陈设试排与通行校核','陈设第 3 版，沿用 Dusk 家具实测尺度。此页单独供设计复核，不纳入屋内存图。','1 : 80    /    A3')
    ox,oy,scale=34,74,80
    def pt(p):return np.asarray(p)/scale+[ox,oy]
    def label(x,y,t,c=ink,size=3.1):
        d.txt(*pt([x,y]),t,size,c,'center',True,bg=paper)
    def rect(q,fill=None,c=muted,dash=None):
        x,y,u,v=q
        d.draw([pt(a) for a in ((x,y),(x,v),(u,v),(u,y))],c,.2,fill,dash,True)
    plan(d,data,(ox,oy),scale,True,labels=False)
    for k,role,*r in SCENE['joinery']:
        if role=='board':
            label((r[0]+r[2])/2,r[1]-116,'推理墙',blue,2.32)
            continue
        rect(r,white,blue)
        if role in ('desk','wardrobe'):label((r[0]+r[2])/2,(r[1]+r[3])/2+60,'电脑桌' if role=='desk' else '衣柜',blue,2.38)
    for key,*_ in SCENE["keepClear"]:
        rect(checks[key],light,muted)
    for name,(r,lines) in items.items():
        if name.startswith('dining_') or name=='pcChair':
            shift=-DRAW if name!='pcChair' and r[1]<LAYOUT['dining'][1] else DRAW
            rect(r+[0,shift,0,shift],None,red,[.85,.62])
        rect(r,white,light)
        for line in lines:d.draw([pt(p) for p in line],muted,.115)
    for i,(r,p,angle) in enumerate(bedding):
        rect(checks[f'bed{i}'],None,red,[.85,.62])
        rect(r,white,blue)
        half=rotation(angle)@[0,-120]
        cross=rotation(angle)@[np.min(r[2:]-r[:2])/2-90,0]
        d.draw([pt(p+half+cross),pt(p-half+cross),pt(p-half-cross),pt(p+half-cross)],blue,.18,'#dbeaf1',closed=True)
        label(*(r[:2]+r[2:])/2+np.array([0,60]),' × '.join(map(str,np.sort(r[2:]-r[:2]))),blue,2.6)
    for path,c in zip(TRIPS+BRANCHES,[teal,blue,red]+[muted]*len(BRANCHES),strict=True):
        d.draw([pt(p) for p in path],c,.46,dash=[1.4,.68])
        d.dot(*pt(path[-1]),.72,c)
    for x,y,t in [(1050,1710,'主卧'),(910,4900,'主卫'),(3840,6900,'过厅'),(3200,10090,'书房'),
                  (6540,2360,'洗衣'),(5590,4320,'储藏'),(8940,1540,'厨房'),(7990,4680,'餐厅'),
                  (5550,9510,'起居室'),(11160,9480,'玄关'),(13050,11020,'衣帽'),
                  (15830,2190,'主角卧室'),(15550,6200,'公卫'),(16060,10660,'次卧')]:
        label(x+400,y,t,ink,2.95)
    for key,y,offset,sz in [('dining',2920,-1.5,2.55),('sofa',10870,1.6,2.55)]:
        x,_,u,_=checks[key]
        d.dimension(pt([x,y]),pt([u,y]),offset,u-x,size=sz)
    end,start=checks['sofa'][1],checks['tea'][3]
    column=checks['sofa'][2]+29
    d.dimension(pt([column,start]),pt([column,end]),-2,end-start,size=2.5)
    _,_,a,_,b,_,_=next(z for z in data['zones'] if z[0]=='12')
    d.dimension(pt([a,6260]),pt([b,6260]),2,b-a,size=2.5)
    d.scale(21,261,1000/scale,3)
    d.txt(82,261,'实线  /  原家具切片与承托面       棕色虚框  /  拉椅与床架预留       圆点  /  试走终点',2.93,muted)
    d.line(283,44,283,262,light,.28)
    d.title(290,45,114,'01    /    原件外包尺寸     ·     mm')
    for i,(label,key) in enumerate([('餐桌','dining'),('餐椅  ×  4','dining_near'),('长座沙发','sofa'),('茶几','tea'),('书桌','desk')]):
        top=65+9*i
        q=items[key][0]
        d.txt(291,top,label,3.62,ink,bold=True)
        d.txt(402,top,f'{q[2]-q[0]}   ×   {q[3]-q[1]}',3.58,blue,'end',True)
        d.line(291,top+2.3,403,top+2.3,light,.13)
    d.txt(291,111,'外包向外取整至毫米。餐椅和电脑椅各留 450。',3.05,muted)
    d.title(290,119,114,'02    /    卧室复用条件')
    for i,t in enumerate(['双人床垫 1 400 × 2 000，单人 800 × 2 000。','承托高 490，床侧留 150，两端各留 80。','北卧朝窗设电脑桌，南墙留推理板。','两间单人卧室共用从旧宅拆出的床。']):
        d.txt(291,137+7*i,t,3.2,ink if i<2 else muted)
    d.title(290,168,114,'03    /    通行核对')
    for i,(c,t) in enumerate([(teal,'前廊经玄关到公卫'),(blue,'起居室经主卧到主卫洗手台'),(red,'后门经洗衣间到厨房、餐厅'),(muted,'分支到东翼两卧、书房和储藏室')]):
        y=185+i*8
        d.line(291,y-1,301,y-1,c,.5,[1.4,.68])
        d.txt(305,y,t,3.22,c,bold=True)
    for i,t in enumerate(['门全开，按半径 305 的圆形平面包络抽查。','计入拉椅和床架余量。沙发与茶几之间','只留落脚空间，主要通道从旁边绕行。','人体转身、双人错身及实际入座仍待实测。']):
        d.txt(291,225+7*i,t,3.08,muted if i<3 else red)
    d.c.showPage()
    d.c.save()
    with pdfium.PdfDocument(pdf) as doc:
        page=doc[0]
        bmp=page.render(scale=210/72)
        bmp.to_pil().save(pdf.with_suffix('.png'))
        bmp.close()
        page.close()
    return pdf

def review_set():
    # Join the two construction sheets and two review sheets for viewing only.
    book=PdfWriter()
    for name,label in [('', '平面和门窗'),('-compare','原宅与新宅对照'),('-fit','家具试排与净距')]:
        book.append(OUT/f'PV-01-N01{name}.pdf',outline_item=label)
    assert len(book.pages)==4
    book.add_metadata({'/Title':'雾松庄园 · 首宅 N01 方案审阅图册'})
    book.write(OUT/'PV-01-N01-review.pdf')
    book.close()

if __name__=='__main__':
    geo.verify()
    source=json.loads(SOURCE.read_text(encoding='utf-8'))
    items={k:furniture(k) for k in LAYOUT}
    bedding=list(beds())
    checks=inspect(source,items,bedding)
    study(source,items,bedding,checks)
    review_set()
