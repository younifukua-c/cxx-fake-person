"""Millimetre drawing primitives for the Pineveil A3 survey plates."""
import math
import numpy as np
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ink='#142e39'
muted='#496571'
blue='#116386'
red='#a34b2b'
light='#abc2c5'
white='#ffffff'
teal='#007871'
paper='#fbfaf6'
for key,font in [('r','Deng'),('b','Dengb')]:
    pdfmetrics.registerFont(TTFont(key,'C:/Windows/Fonts/'+font+'.ttf'))

class Sheet:
    def __init__(self,path,revision,edition='C'):
        self.edition=edition
        self.revision=revision
        self.c=Canvas(str(path),pagesize=(297*mm,420*mm),invariant=True,pageCompression=1)
        self.c.setTitle('雾松庄园 · 首宅测绘图 | PV-01')
        self.c.setAuthor('Pineveil')
    def draw(self,points,color=ink,w=.2,fill=None,dash=None,closed=False):
        c=self.c
        if color:
            c.setStrokeColor(HexColor(color)); c.setLineWidth(w*mm)
        if fill:c.setFillColor(HexColor(fill))
        if dash:c.setDash([q*mm for q in dash])
        p=c.beginPath()
        for i,(x,y) in enumerate(points):
            (p.lineTo if i else p.moveTo)(x*mm,(420-y)*mm)
        if closed:p.close()
        c.drawPath(p,stroke=int(bool(color)),fill=int(bool(fill)),fillMode=1)
        if dash:c.setDash()
    def box(self,x,y,b,h,fill=None,color=ink,w=.2):
        self.draw([(x,y),(x+b,y),(x+b,y+h),(x,y+h)],color,w,fill,closed=True)
    def line(self,x,y,u,v,color=ink,w=.2,dash=None):
        self.draw([(x,y),(u,v)],color,w,dash=dash)
    def dot(self,x,y,r,fill=ink,stroke=None):
        c=self.c
        if fill:c.setFillColor(HexColor(fill))
        if stroke:c.setStrokeColor(HexColor(stroke));c.setLineWidth(.22*mm)
        c.circle(x*mm,(420-y)*mm,r*mm,stroke=int(bool(stroke)),fill=int(bool(fill)))
    def txt(self,x,y,label,size=3,color=ink,align='start',bold=False,angle=0,bg=None):
        c=self.c
        label=str(label)
        face='b' if bold else 'r'
        width=pdfmetrics.stringWidth(label,face,size*mm)
        pos=-width*{'start':0,'center':.5,'end':1}[align]
        c.saveState(); c.translate(x*mm,(420-y)*mm); c.rotate(-angle)
        if bg:
            c.setFillColor(HexColor(bg));c.rect(pos-.8*mm,-size*.24*mm,width+1.6*mm,size*1.17*mm,fill=1,stroke=0)
        c.setFillColor(HexColor(color)); c.setFont(face,size*mm)
        c.drawString(pos,0,label); c.restoreState()
    def dimension(self,a,b,offset,label,color=blue,size=2.8):
        a,b=np.array(a,float),np.array(b,float)
        u=(b-a)/np.linalg.norm(b-a);v=u[::-1]*[-1,1]
        x,y=a+offset*v,b+offset*v
        s=1 if offset>=0 else -1
        for base,p in [(a,x),(b,y)]:
            self.draw([base+v*s*.6,p+v*s*1.8],color,.15)
            self.draw([p-u*1.12+v*1.12,p+u*1.12-v*1.12],color,.41)
        self.draw([x-u*1.5,y+u*1.5],color,.18)
        angle=math.degrees(math.atan2(u[1],u[0]))
        if angle>89:angle-=180
        if angle<-90:angle+=180
        self.txt(*((x+y)/2-v*(1.3 if np.dot(u,[math.cos(math.radians(angle)),math.sin(math.radians(angle))])>0 else -1.3)),label,size,color,'center',True,angle,paper)
    def frame(self,no,name,en,sc):
        self.box(0,0,297,420,paper,None)
        self.box(9,8,279,404,None,ink,.55)
        self.box(10.2,9.2,276.6,401.6,None,ink,.12)
        self.txt(16,18,'雾 松 庄 园    /    首 宅 建 造 存 图' if self.edition=='H01' else '雾 松 庄 园    /    首 宅 测 绘',3.3,teal,bold=True)
        self.txt(16,29,name,7.4,ink,bold=True)
        self.txt(16,36,en,2.9,muted,bold=True)
        self.txt(281,25,'A–0'+str(no),9.2,blue,'end',True)
        self.txt(281,35,'PV  ·  01      /      DUSK     +     '+self.revision,3,muted,'end',True)
        self.line(15,40,282,40,ink,.43)
        self.box(15,386,267,19,white,ink,.35)
        for x in [104,185,224,255]:self.line(x,386,x,405,ink,.25)
        for x,title,body in [(18,'工程名称   /   PROJECT','雾松庄园  ·  首宅  01'),(107,'图名   /   DRAWING',name),(188,'图纸比例   /   SCALE',sc),(227,'版本   /   REV',self.edition+'   ·   '+self.revision),(258,'图号   /   ID','A–0'+str(no))]:
            self.txt(x,392,title,2.52,muted,bold=True)
            self.txt(x,401,body,3.9 if x!=227 else 3.22,ink,bold=True)
    def scale(self,x,y,unit,bar):
        for i in range(bar):
            self.box(x+i*unit,y,unit,1.7,ink if i%2==0 else white,ink,.2)
            self.txt(x+i*unit,y-1.6,i,2.65,ink,'center',True)
        self.txt(x+unit*bar,y-1.6,str(bar)+' m',2.65,ink,'center',True)
    def title(self,x,y,b,label):
        self.line(x,y,x+b,y,ink,.38)
        self.txt(x,y+6,label,3.42,teal,bold=True)
