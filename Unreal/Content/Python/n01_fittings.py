"""Furniture in local joinery frames. No movable item enters the construction record."""
from n01_assembly import block, item, plan, fit


def install(name,kind,x,y,u,v):
    cx,cy = (x+u)/2,(y+v)/2
    if kind in ("wc","basin","sink"):
        if kind=="wc":
            item(name,"Water_closet","WC",u-263,cy,90)
        elif kind=="basin":
            item(name,"Washstand","Basin",cx,v-233,180)
        elif y>plan["shell"][2]:
            item(name,"Washstand","Basin",x+233,cy,-90)
        return
    across = u-x>v-y
    w,d = (u-x,v-y) if across else (v-y,u-x)
    def cut(key,a,b,z,width,depth,h,finish,solid=True):
        centre = (x+a,y+b,z) if across else (x+b,y+a,z)
        size = (width,depth,h) if across else (depth,width,h)
        block(name+"."+str(key),kind,centre,size,finish,solid)
    if kind in ("tub","shower"):
        high = 514 if kind=="tub" else 75
        cut("base",w/2,d/2,27,w,d,54,246)
        for j in (0,1):
            cut("long"+str(j),w/2,28+j*(d-56),high/2,w,56,high,246)
            cut("end"+str(j),28+j*(w-56),d/2,high/2,56,d-112,high,246)
        cut("tap",100,d/2,high+60,200,36,42,13)
    elif kind=="desk":
        cut("top",w/2,d/2,735,w,d,54,301)
        for j in (0,1):
            cut(j,87+j*(w-174),d/2,354,65,d-50,708,302)
        cut("tower",180,260,246,186,430,492,71)
        cut("foot",w/2,237,773,300,191,22,71)
        cut("neck",w/2,190,871,64,60,174,71)
        cut("monitor",w/2,215,1066,524,70,350,71)
        cut("screen",w/2,252,1066,487,5,309,35)
        cut("keyboard",w/2,510,777,448,163,30,71)
        cut("mouse",w/2+312,540,781,62,110,38,71)
        for i in range(5):
            cut("keys"+str(i),w/2,451+i*29,795,424,21,6,35,False)
    elif kind=="board":
        cut("oak",w/2,d/2,1620,w,d,978,302)
        cut("cork",w/2,0,1620,w-68,11,910,12)
        for i,(a,z) in enumerate(((262,1750),(538,1560),(883,1660),(1115,1830))):
            cut("paper"+str(i),a,-7,z,191,3,144,246,False)
            cut("pin"+str(i),a,-14,z+50,14,12,14,13,False)
    elif kind in ("archive","shelves","wardrobe"):
        high = 975 if kind=="archive" else 2130
        back = kind=="archive" or name=="cedar" or x>14000
        def depth(b):
            return d-b if back else b
        cut("back",w/2,depth(18),high/2,w,36,high,302)
        for j in (0,1):
            cut("side"+str(j),22+j*(w-44),d/2,high/2,44,d,high,11)
        for i in range(3 if kind=="archive" else 6):
            cut(i,w/2,d/2,43+i*(high-70)/(2 if kind=="archive" else 5),w-88,d,44,301)
        if kind=="shelves" and across:
            # Shelf 3. This location belongs to the case, not the map origin.
            z = 43+2*(high-70)/5+22
            cut("packet",w*.59,d-165,z+2,210,149,4,246)
        if kind=="wardrobe":
            for i in (0,1):
                cut("front"+str(i),w/4+i*w/2,depth(d-15),high/2,w/2-8,32,high-6,11)
                cut("pull"+str(i),w/2-68+136*i,depth(d+16),988,22,36,176,13)
        elif kind=="archive":
            for i in range(13):
                cut("album"+str(i),97+86*i,110,703,76,329,325,332 if i%3 else 317)
                cut("band"+str(i),97+86*i,-57,758,63,7,38,13,False)
            for i in range(3):
                cut("drawer"+str(i),w*(1+2*i)/6,d/2,260,w/3-33,d-70,364,302)
                cut("label"+str(i),w*(1+2*i)/6,26,287,108,24,42,13)
    elif kind=="laundry":
        for i in (0,1):
            cut(i,w/4+w*i/2,d/2,433,w/2-18,d-20,866,246)
            cut("panel"+str(i),w/4+w*i/2,d-6,749,w/2-38,16,125,71)
    elif kind=="counter" and not across:
        cut("base",w/2,d/2,422,w,d-70,844,302)
        cut("slab",w/2,d/2,868,w,d,48,245)
        for i in range(6):
            cut(i,w*(1+2*i)/12,28,438,w/6-11,32,789,11)
            cut("handle"+str(i),w*(1+2*i)/12,5,705,120,28,23,13)


def furnish():
    for row in fit["items"]:
        item(*row)
    for i,row in enumerate(plan["fixed"]):
        kind,x,y,u,v = row
        if kind=="shelves" and any(role=="Storage" and x<a<u and y<b<v
                                   for _,_,role,a,b,*rest in fit["items"]):
            continue  # Existing cabinet already fills this recess.
        install("fixture"+str(i),*row)
    for row in fit["joinery"]:
        install(*row)
