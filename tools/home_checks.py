"""Plan-only checks on architectural inputs. No substitution for a UE collision test."""
import math
from home_proposal import openings
from numpy import asarray, linspace, concatenate, maximum, minimum, linalg

TRIPS=[
    [(11600,13050),(11600,7400),(13300,7400),(13300,5130),(15130,5130)],
    [(8020,7760),(6880,7760),(6880,6500),(3780,6500),(3780,3610),(2100,3610),(2100,5080),(1660,5620),(1660,6240)],
    [(6290,-1080),(6290,1540),(5640,1540),(5640,2020),(10600,2020),(10600,4650)]
]

def barriers(data):
    holes=list(openings(data))
    for key,axis,c,a,b in data['walls']:
        side=(data['shell'][2] if key in ('north','south','east','west') else data['partition'])/2
        def rect(t,q,m,n):
            return (t,m,q,n) if axis=='x' else (m,t,n,q)
        for i,_,t,width,_,_,(sign,direction,label) in sorted(
                [h for h in holes if h[0][0]=='M' and h[1]==key],key=lambda h:h[2]):
            yield key,rect(a,t,c-side,c+side)
            if sign:
                hinge=t+(0 if sign>0 else width)
                z=c+width*direction
                yield i,rect(hinge-22,hinge+22,min(c,z),max(c,z))
            a=t+width
        yield key,rect(a,b,c-side,c+side)
    for k,*r in data['fixed']:
        yield k,r

def check(data,trips=TRIPS):
    obstacles=list(barriers(data))
    def clearance(parts,skip=()):
        points=concatenate([linspace(p,q,2+int(math.dist(p,q)/10)) for p,q in zip(parts,parts[1:])])
        def gap(b):
            v=asarray(b)
            return linalg.norm(points-maximum(v[:2],minimum(v[2:],points)),axis=1).min()
        return min((round(float(gap(b)),1),k) for k,b in obstacles if k not in skip)
    for trip in trips:
        distance,hit=clearance(trip)
        assert distance>=305,(hit,distance,trip)
        print('plan route minimum sampled distance (mm)',distance,hit)
    for i,key,t,b,axis,n,extra in openings(data):
        if not i.startswith('M'): continue
        p,q=((t+b/2,n-400),(t+b/2,n+400)) if axis=='x' else ((n-400,t+b/2),(n+400,t+b/2))
        distance,hit=clearance([p,q])
        assert distance>=305,(i,hit,distance)
        sign,side,_=extra
        if not sign: continue
        pivot=t if sign>0 else t+b
        # Quarter disk swept by a hinged leaf must miss the fixed fixtures.
        for fname,x,y,u,v in data['fixed']:
            if axis=='y': x,y,u,v=y,x,v,u
            ahead=sorted([(x-pivot)*sign,(u-pivot)*sign])
            into=sorted([(y-n)*side,(v-n)*side])
            if min(ahead[1],into[1])<0:continue
            assert math.hypot(max(0,ahead[0]),max(0,into[0]))>b+22,(i,fname)
    print('verified',len(data['doors']),'openings and fixture clearances')
