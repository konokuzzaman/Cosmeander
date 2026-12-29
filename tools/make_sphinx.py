import numpy as np, trimesh
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
# metres. x = forward (east), y up, z right. Body 73 m long, 20 m high, 19 m wide.
h=.42; X=np.arange(-42,42,h);Y=np.arange(-2,23,h);Z=np.arange(-13,13,h)
x,y,z=np.meshgrid(X,Y,Z,indexing='ij')
def box(c,b,r,yaw=0):
    q=[np.abs(x-c[0])-b[0]+r,np.abs(y-c[1])-b[1]+r,np.abs(z-c[2])-b[2]+r]
    return np.sqrt(sum(np.maximum(k,0)**2 for k in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def ell(c,r): 
    k=np.sqrt(((x-c[0])/r[0])**2+((y-c[1])/r[1])**2+((z-c[2])/r[2])**2); return (k-1)*min(r)
def smin(a,b,k): t=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-t)+a*t-k*t*(1-t)
az=np.abs(z)
d=box((-8,5,0),(24,6.2,5.6),3.4)                       # body
d=smin(d,ell((-26,5,0),(9,8.4,8.6)),3)                 # haunches
d=smin(d,box((9,7,0),(6,7,5.2),3),2.5)                 # chest
def boxz(c,b,r):
    q=[np.abs(x-c[0])-b[0]+r,np.abs(y-c[1])-b[1]+r,np.abs(az-c[2])-b[2]+r]
    return np.sqrt(sum(np.maximum(k,0)**2 for k in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
d=smin(d,boxz((22,1.6,5.4),(15.5,2.2,1.9),1.1),1.2)    # front paws
d=smin(d,boxz((-22,1.4,8.6),(8,1.9,1.7),1.1),1.2)      # back paws
neck=box((9.5,11.5,0),(2.6,2.2,2.7),1.4); d=smin(d,neck,1.6)
# Weathered layers and noise
rng=np.random.default_rng(3); n=gaussian_filter(rng.standard_normal(d.shape),2.4); n/=n.std(); n2=gaussian_filter(rng.standard_normal(d.shape),1.0); n2/=n2.std()
lay=np.sin(y*3.1+.5*n)*.16+np.sin(y*1.27+2)*.20
w=np.where(y>12.5,.25,1.); d=d+lay*w+n*.10*w+n2*.04
d=np.maximum(d,-(y+1.5))
v,f,_,_=marching_cubes(d,0,spacing=(h,h,h)); v+=[X[0],Y[0],Z[0]]
m=trimesh.Trimesh(v,f[:,::-1]); m=max(m.split(only_watertight=False),key=lambda q:len(q.faces)); m=m.simplify_quadric_decimation(face_count=22000); m.fix_normals()
print(len(m.vertices),len(m.faces),m.bounds); m.vertex_normals


bodym=m
import numpy as np, trimesh
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
# metres. x = forward (east), y up, z right. Body 73 m long, 20 m high, 19 m wide.
h=.13; X=np.arange(4.5,16,h);Y=np.arange(9.5,22.5,h);Z=np.arange(-6,6,h)
x,y,z=np.meshgrid(X,Y,Z,indexing='ij')
def box(c,b,r,yaw=0):
    q=[np.abs(x-c[0])-b[0]+r,np.abs(y-c[1])-b[1]+r,np.abs(z-c[2])-b[2]+r]
    return np.sqrt(sum(np.maximum(k,0)**2 for k in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def ell(c,r): 
    k=np.sqrt(((x-c[0])/r[0])**2+((y-c[1])/r[1])**2+((z-c[2])/r[2])**2); return (k-1)*min(r)
def smin(a,b,k): t=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-t)+a*t-k*t*(1-t)
az=np.abs(z)
def boxz(c,b,r):
    q=[np.abs(x-c[0])-b[0]+r,np.abs(y-c[1])-b[1]+r,np.abs(az-c[2])-b[2]+r]
    return np.sqrt(sum(np.maximum(k,0)**2 for k in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r

from scipy.ndimage import gaussian_filter
neck=box((9.6,12,0),(2.5,3.2,2.6),1.3)
# Headcloth: domed top, wide wings behind the ears, lappets on the chest
t=np.clip((y-13.2)/6.3,0,1); half=np.interp(y,[9,12.6,14.2,16.4,18.2,19.4,20.4,21],[2.6,2.9,4.1,4.55,4.1,3.2,1.9,.3])
backx=np.interp(y,[9,13,16,19,20.6],[6.9,6.6,6.2,6.6,8.4]); frontx=np.interp(y,[9,12.6,14,16.5,18.6,19.6,20.6],[11.5,11.7,11.2,11.0,12.4,12.1,10.6])
cloth=np.maximum.reduce([az-half,backx-x+.6*(az/4.6)**2,x-frontx+.5*(az/4.6)**2,y-20.75]); cloth=gaussian_filter(cloth,2.2)
cloth+=.085*np.sin((y+az*.35)*7.0)*np.clip((az-1.9)/.6,0,1)
band=box((12.35,18.75,0),(.55,.34,2.45),.25)
face=ell((11.15,16.0,0),(2.35,3.15,2.28)); jaw=ell((11.7,14.35,0),(1.6,1.35,1.55)); f=smin(face,jaw,.7)
cheek=ell((0,0,0),(1,1,1))*0+np.sqrt(((x-12.75)/.75)**2+((y-15.6)/.8)**2+((az-1.05)/.8)**2)-1; f=smin(f,cheek*.75,.35)
brow=np.sqrt(((x-13.1)/.55)**2+((y-17.45-.12*np.cos(az*1.6))/.2)**2+((az-.95)/.85)**2)-1; f=smin(f,brow*.2,.16)
sock=np.sqrt(((x-13.45)/.62)**2+((y-16.92)/.42)**2+((az-.98)/.72)**2)-1; f=np.maximum(f,-sock*.40)
eye=np.sqrt(((x-12.92)/.36)**2+((y-16.88)/.24)**2+((az-.98)/.56)**2)-1; f=np.minimum(f,eye*.24)
stump=np.sqrt(((x-13.25)/.42)**2+((y-16.15)/.75)**2+(z/.42)**2)-1; f=smin(f,stump*.4,.15); scar=np.sqrt(((x-13.85)/.42)**2+((y-15.95)/.62)**2+(z/.62)**2)-1; f=np.maximum(f,-scar*.4)
ul=np.sqrt(((x-13.02)/.42)**2+((y-15.02)/.17)**2+(z/.92)**2)-1; ll=np.sqrt(((x-13.0)/.40)**2+((y-14.68)/.18)**2+(z/.78)**2)-1; f=smin(smin(f,ul*.17,.09),ll*.18,.09)
chin=np.sqrt(((x-12.75)/.55)**2+((y-13.95)/.45)**2+(z/.7)**2)-1; f=smin(f,chin*.45,.25)
ear=np.sqrt(((x-11.15)/.42)**2+((y-16.5)/.92)**2+((az-2.75)/.42)**2)-1; f=smin(f,ear*.42,.12)
d=smin(smin(f,cloth,.12),neck,.7); d=smin(d,band,.12)
rng=np.random.default_rng(4); n=gaussian_filter(rng.standard_normal(d.shape),5.); n/=n.std(); n2=gaussian_filter(rng.standard_normal(d.shape),1.6); n2/=n2.std()
neckw=np.clip((14.0-y)/2.5,0,1); d=d+n*.05+n2*.012+neckw*(np.sin(y*3.1)*.22+np.sin(y*1.3)*.16)
v,f_,_,_=marching_cubes(d,0,spacing=(h,h,h)); v+=[X[0],Y[0],Z[0]]
hm=trimesh.Trimesh(v,f_[:,::-1]); hm=max(hm.split(only_watertight=False),key=lambda q:len(q.faces)); hm=hm.simplify_quadric_decimation(face_count=30000); print('vol',hm.volume); hm.invert() if hm.volume<0 else None

m=trimesh.util.concatenate([bodym,hm]); print(len(m.vertices),len(m.faces),hm.bounds)
v=np.round(np.asarray(m.vertices)*500).astype('<i2');f=np.asarray(m.faces).astype('<u2'); assert len(v)<65536
open('public/data/sphinx.bin','wb').write(np.array([len(v),len(f)],'<u4').tobytes()+v.tobytes()+f.tobytes())
