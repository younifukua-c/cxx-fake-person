"""Build local fitting and wrist caches from the installed DNA 2.8 body."""
import json
import math
from pathlib import Path
import struct

source = Path('Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/body.dna')
out = Path('E:/temp/Pineveil/Studio')
data = source.read_bytes()
if data[:7] != b'DNA\0\x02\0\x08':
    raise ValueError('Unexpected DNA version')


def uint(pos):
    return struct.unpack_from('>I', data, pos)[0]


def values(kind):
    global cursor
    n = uint(cursor)
    cursor += 4
    buf = struct.unpack_from('>'+str(n)+kind, data, cursor)
    cursor += n*struct.calcsize(kind)
    return buf


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def norm(a):
    return [x/math.sqrt(dot(a,a)) for x in a]


def cross(a,b):
    return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]


# Read only LOD0, retaining its original texture chart and finger influences.
cursor = uint(data.index(b'geom')+8)+8
x,y,z,u,v,_,_,_,position,uv,_ = [values(k) for k in 'ffffffffIII']
if len(x)!=30455 or len(position)!=32334:
    raise ValueError('Verify the body layout before sampling')
face_count = uint(cursor)
cursor += 4
faces = [values('I') for _ in range(face_count)]
cursor += 2
if uint(cursor)!=len(x):
    raise ValueError('Missing skin weights')
cursor += 4
weights = []
for i in range(len(x)):
    w,j = values('f'),values('H')
    weights.append(list(zip(j,w)))

# Wrist center in the source A pose. Rotate into the inspection rig.
up = norm([-.415,.72,-.56])
right = norm(cross(up,[-.14,.46,.87]))
front = cross(right,up)
center = (48.75,105.4,14.7)
points = []
for p in zip(x,y,z):
    local = [a-b for a,b in zip(p,center)]
    points.append([round(6.25*dot(local,axis),4) for axis in (right,up,front)])
keep = {i for i,(a,b,c) in enumerate(points) if abs(a)<61 and -139<b<40 and abs(c)<78}
order = {}
indices = []
extra = []
for face in faces:
    if not all(position[j] in keep for j in face):
        continue
    verts = [order.setdefault(k,len(order)) for k in face]
    for j in range(2,len(verts)):
        tri = [verts[0],verts[j-1],verts[j]]
        indices.extend(tri)
        if all(points[position[k]][2]<-17 and points[position[k]][1]<-44 for k in face):
            extra.extend(tri)

# Independent phalanx and metacarpal weights. Do not split the palm,
# cut the nail beds or cap the roots of the fingers.
groups = [(63,79),(102,123),(80,101),(41,62),(19,40)]
xyz,coords,blend = [],[],[]
for k in order:
    i=position[k]
    xyz.extend(points[i])
    coords.extend([round(u[uv[k]]-1,7),round(v[uv[k]],7)])
    for lower,upper in groups:
        blend.append(round(sum(w for j,w in weights[i] if lower<=j<=upper),4))
if len(order)<5000 or not all(0<=a<=1 for a in coords):
    raise ValueError('Unexpected hand data')
out.mkdir(parents=True,exist_ok=True)
temp = out / 'wrist.tmp'
temp.write_text(json.dumps(dict(xyz=xyz,uv=coords,index=indices,weights=blend,extra=extra),separators=(',',':')))
temp.replace(out/'wrist.json')
print(len(order),'vertices',len(indices)//3,'triangles')

# Preserve the full LOD0 surface, including the left and right UV islands.
# Only the 92-vertex collar boundary is open where Head DNA would join.
surface, chart, origins, per_vertex = [], [], [], []
triangles, edges = [], {}
for k, i in enumerate(position):
    surface.extend(round(q[i],5) for q in (x,y,z))
    chart.extend([round(u[uv[k]]-1,7),round(v[uv[k]],7)])
    origins.append(i)
    hand = abs(x[i]) > 39 and y[i]<109
    if hand:
        offset = 131 if x[i]<0 else 0
        per_vertex.append([k]+[round(sum(w for j,w in weights[i] if lo<=j-offset<=hi),5) for lo,hi in groups])
for f in faces:
    for a,b in zip(f,f[1:]+f[:1]):
        edge=tuple(sorted((position[a],position[b])))
        if edge in edges:
            del edges[edge]
        else:
            edges[edge]=(a,b)
    for n in range(2,len(f)):
        triangles.extend([f[0],f[n-1],f[n]])
if len(edges)!=92 or min(y[position[k]] for edge in edges.values() for k in edge)<140:
    raise ValueError('Check the collar boundary')
payload=dict(xyz=surface,uv=chart,index=triangles,source=origins,edge=list(edges.values()),
             wrist=center,basis=[right,up,front],digits=per_vertex)
temp=out/'fit.tmp'
temp.write_text(json.dumps(payload,separators=(',',':')))
temp.replace(out/'fit.json')
print(len(origins),'fitting vertices',len(triangles)//3,'triangles')
