"""Keep Dusk as the source for the before view only. Never ship this review sheet."""
from pypdf import PdfReader,PdfWriter,Transformation
from home_proposal import Sheet,OUT,frame,plan,mm,ink,teal,red,blue,muted,paper,json,SOURCE
from home_checks import TRIPS,check
import tempfile
from pathlib import Path

def comparison(d,data):
    check(data)
    frame(d,data,3,'居住关系与动线对照','左侧为既有 Dusk 实测 C 版，右侧为独立的新建方案。两图比例不同。','对照示意')
    d.title(16,44,149,'原宅    /    Dusk C    ·    47368ed')
    d.title(178,44,226,'新宅    /    N01    ·    公共起居居中，卧室从两侧过厅进入')
    d.line(171,43,171,262,muted,.25)
    ox,oy=196,78
    scale=96
    plan(d,data,(ox,oy),scale,True)
    def route(x,y,n,c,desc,points):
        xy=[(ox+p/scale,oy+q/scale) for p,q in points]
        d.draw(xy,c,.72,dash=[1.9,.7])
        for a,b in (xy[0],xy[-1]): d.dot(a,b,1.23,paper,c)
        d.dot(x+1,y-1,1.23,c)
        d.txt(x+6,y,desc,3.25,ink,bold=True)
        a,b=xy[-1]
        d.txt(a+2.3,b-1,n,2.97,c,bold=True)
    route(180,235,'A',teal,'A    前廊  →  玄关  →  东侧走廊  →  公卫',
          TRIPS[0])
    route(180,244,'B',blue,'B    起居室  →  西侧过厅  →  父母房  →  主卫',
          TRIPS[1])
    route(180,253,'C',red,'C    后院  →  换鞋洗手  →  厨房  →  餐区',
          TRIPS[2])
    d.txt(180,263,'线路示意使用各门洞中心附近的通道。仅作平面关系复核，门扇、净宽和身体动态需在关卡复测。',2.98,muted)
    for i,t in enumerate(['原宅只有两间卧室、一间公卫。','次卧与公卫的入口靠近共用餐厨区。','原测绘图包含可移动家具，作为既有状态留档。','本次另起新户型，保留原件以便比较。']):
        d.txt(19,234+i*8,t,3.22,muted)

if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        path=Path(tmp)/'review.pdf'
        d=Sheet(path,'N01')
        comparison(d,json.loads(SOURCE.read_text(encoding='utf-8')))
        d.c.showPage()
        d.c.save()
        page=PdfReader(path).pages[0]
        old=PdfReader(OUT/'Pineveil-01.pdf').pages[0]
        page.merge_transformed_page(old,Transformation().scale(.406).translate(30*mm,72*mm))
        w=PdfWriter()
        w.add_page(page).compress_content_streams()
        w.write(OUT/'PV-01-N01-compare.pdf')
