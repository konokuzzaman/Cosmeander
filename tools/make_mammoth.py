import numpy as np,json,struct,fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.sparse import csr_matrix
from rigs import leg,chain
r=.035; X=np.arange(-2.1,3.0,r); Y=np.arange(-.12,3.7,r); Z=np.arange(-1.15,1.15,r); G=np.stack(np.meshgrid(X,Y,Z,indexing='ij'),-1).astype(np.float32)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ell(c,R): q=(G-np.array(c,np.float32))/np.array(R,np.float32); l=np.linalg.norm(q,axis=-1); return (l-1)*min(R)*1.0
def cap(a,b,ra,rb):
    a=np.array(a,np.float32); b=np.array(b,np.float32); d=b-a; h=np.clip(((G-a)@d)/(d@d),0,1); return np.linalg.norm(G-a-h[...,None]*d,axis=-1)-(ra+(rb-ra)*h)
D=ell((-.05,1.98,0),(1.35,.86,.66)); 
for q,k in [(ell((.78,2.32,0),(.62,.72,.52)),.35),(ell((-.95,1.92,0),(.62,.72,.58)),.35),(cap((1.0,2.35,0),(1.6,2.55,0),.50,.42),.3),(ell((1.78,2.62,0),(.40,.62,.38)),.22),(ell((1.66,3.05,0),(.27,.26,.26)),.18),(cap((1.95,2.35,0),(2.08,2.1,0),.30,.27),.2)]: D=smin(D,q,k)
T=[(2.06,2.2,0),(2.28,1.72,0),(2.36,1.2,0),(2.32,.72,0),(2.44,.40,0),(2.62,.42,0)]; tr=[.25,.19,.145,.11,.085,.07]
t=cap(T[0],T[1],tr[0],tr[1])
for i in range(1,5): t=smin(t,cap(T[i],T[i+1],tr[i],tr[i+1]),.05)
D=smin(D,t,.12)
for s in (1,-1):
    for pts,rad in [([(.78,1.75,.36),(.72,1.02,.42),(.77,.45,.42),(.80,.10,.42)],[.40,.25,.20,.25]),([(-.95,1.65,.34),(-.80,1.0,.40),(-1.0,.44,.40),(-.95,.10,.40)],[.46,.27,.185,.235])]:
        p=[(a,b,c*s) for a,b,c in pts]; l=cap(p[0],p[1],rad[0],rad[1]); l=smin(l,cap(p[1],p[2],rad[1],rad[2]),.08); l=smin(l,cap(p[2],p[3],rad[2],rad[3]),.06); D=smin(D,l,.18)
    e=np.maximum(ell((1.50,2.42,.50*s),(.20,.30,.11)),-10); D=smin(D,e,.05)
    D=smin(D,ell((1.98,2.02,.2*s),(.16,.2,.13)),.1)
D=smin(D,cap((-1.52,1.95,0),(-1.78,1.25,0),.075,.045),.08); D=np.maximum(D,-(G[...,1]-0.0))
v,f,_,_=marching_cubes(D,0,spacing=(r,r,r)); v+=np.array([X[0],Y[0],Z[0]]); f=f[:,::-1]
v,f=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=11000)
fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); 
if (fn*(v[f].mean(1)-v.mean(0))).sum()<0: f=f[:,::-1]; fn=-fn
N=np.zeros_like(v); [np.add.at(N,f[:,i],fn) for i in range(3)]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
R={'body':(None,[((-.9,1.95,0),(.8,2.1,0),.75)],0),'neck0':('body',[((1.15,2.4,0),(1.45,2.5,0),.42)],0),'head':('neck0',[((1.78,2.4,0),(1.7,3.05,0),.38)],0),**chain('trunk','head',T,[.22,.17,.13,.1,.09]),'tail0':('body',[((-1.55,1.85,0),(-1.78,1.25,0),.12)],0)}
for s in (1,-1):
    k='L' if s>0 else 'R'
    R.update(leg('h'+k,'body',s,(-.92,1.6,.36*s),(-.80,1.0,.40*s),(-1.0,.42,.40*s),(-.98,.10,.40*s),(-.78,.05,.40*s),[.36,.26,.22,.22])); R.update(leg('f'+k,'body',s,(.78,1.7,.38*s),(.72,1.02,.42*s),(.77,.44,.42*s),(.78,.10,.42*s),(.98,.05,.42*s),[.34,.25,.22,.22]))
names=list(R); W=np.zeros((len(v),len(names)),np.float32)
for bi,(bn,(par,segs,side)) in enumerate(R.items()):
    best=np.full(len(v),1e9)
    for a_,b_,q in segs: a_=np.array(a_);b_=np.array(b_); d=b_-a_; h=np.clip(((v-a_)@d)/(d@d),0,1); best=np.minimum(best,np.linalg.norm(v-(a_+h[:,None]*d),axis=1)/q)
    w=1/(best**2+.02)**2.5; W[:,bi]=w*(np.clip((v[:,2]*side-.03)/.12,0,1) if side else 1)
W/=W.sum(1,keepdims=True); ed=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); A=csr_matrix((np.ones(len(ed)*2),(np.r_[ed[:,0],ed[:,1]],np.r_[ed[:,1],ed[:,0]])),shape=(len(v),)*2); A.data[:]=1; dg=np.asarray(A.sum(1)).ravel()
for _ in range(8): W=.4*W+.6*(A@W)/dg[:,None]
o=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,o,1); w/=w.sum(1,keepdims=True); wb=np.round(w*255).astype(int); wb[:,0]+=255-wb.sum(1)
b0,b1=v.min(0),v.max(0); head=json.dumps(dict(nv=len(v),ni=int(f.size),lo=b0.tolist(),hi=b1.tolist(),bones=[[k,names.index(p) if p else -1,list(sg[0][0]),list(sg[-1][1])] for k,(p,sg,_) in R.items()])).encode(); head+=b' '*((-len(head)-4)%8)
with open('public/wild/beasts/mammoth.bin','wb') as fo:
    fo.write(struct.pack('I',len(head))+head); fo.write(np.round((v-b0)/(b1-b0)*65535).astype('u2').tobytes()); fo.write(np.zeros((len(v),2),'u2').tobytes()); fo.write(np.round(N*127).astype('i1').tobytes()); fo.write(o.astype('u1').tobytes()); fo.write(wb.astype('u1').tobytes()); fo.write(f.astype('u4').tobytes())
print(len(v),len(f),b0,b1)
