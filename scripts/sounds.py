# The sounds of the app (public/app/snd, src/sounds.ts), all synthesised here: no samples, no licences.
# Run: pip install numpy scipy; python3 scripts/sounds.py <folder>; then ffmpeg -i x.wav -ac 1 -b:a 80k x.mp3
import numpy as np, os, wave, sys
from scipy.signal import butter, sosfilt, fftconvolve
R=44100; rng=np.random.default_rng(7)
def T(s): return np.arange(int(s*R))/R
def mix(L,*parts):
    o=np.zeros(int(L*R))
    for at,x,v in parts:
        i=int(at*R); x=x[:max(0,len(o)-i)]; o[i:i+len(x)]+=x*v
    return o
def lp(x,f,n=2): return sosfilt(butter(n,f,fs=R,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=R,output='sos'),x)
def oud(f,s=1.6,br=.5):
    # double course: two slightly detuned Karplus-Strong strings, warm body
    out=0
    for d in (-1.8,1.8):
        ff=f*2**(d/1200); n=R/ff-.5; N=int(n); fr=n-N; L=int(s*R)
        b=lp(rng.uniform(-1,1,N),1400+2600*br,1); b-=b.mean(); pos=max(1,int(N*.17)); b=b-np.roll(b,pos)
        y=np.zeros(L+N+2); y[1:N+1]=b
        g=.9965 if f<200 else .994
        for i in range(N+2,L+N+2): y[i]=g*((1-fr)*.5*(y[i-N]+y[i-N-1])+fr*.5*(y[i-N-1]+y[i-N-2]))
        out=out+y[N:N+L]
    t=T(s)[:len(out)]
    body=out+.5*bp(out,90,260)+.25*bp(out,350,600)
    body=body*np.minimum(1,(s-t)/.08); return body/np.abs(body).max()
def brass(f,s=2.2):
    t=T(s); x=sum(a*np.sin(2*np.pi*f*r*t+p)*np.exp(-t*d) for r,a,d,p in ((1,1,2.2,0),(1.003,.6,2.4,1),(2.01,.45,3.6,0),(2.74,.3,5.5,0),(4.1,.16,9,0),(5.43,.09,14,0)))
    x*=np.minimum(1,t/.004)*np.minimum(1,(s-t)/.1); return x/np.abs(x).max()
def drop(f=900,s=.22):
    t=T(s); ph=2*np.pi*np.cumsum(f*(1+1.1*(1-np.exp(-t*22))))/R
    x=np.sin(ph)*np.exp(-t*24)*np.minimum(1,t/.003); return x/np.abs(x).max()
def duff(lo=True,s=.9):
    t=T(s); f=165 if lo else 330  # a phone's speaker is silent below ~200 Hz: the overtones carry the low stroke
    x=np.sin(2*np.pi*np.cumsum(f*(1+.35*np.exp(-t*38)))/R)*np.exp(-t*(7 if lo else 17))
    x+=.8*np.sin(2*np.pi*f*1.59*t)*np.exp(-t*(11 if lo else 24))+.5*np.sin(2*np.pi*f*2.14*t)*np.exp(-t*18)
    x+=(.16 if lo else .5)*bp(rng.normal(size=len(t)),*(400,1600) if lo else (900,4200))*np.exp(-t*(60 if lo else 45))
    x*=np.minimum(1,(s-t)/.05); return x/np.abs(x).max()
def ney(f,s,a=.09):
    t=T(s); v=1+.006*np.sin(2*np.pi*5*t)*np.clip((t-.25)/.3,0,1); ph=2*np.pi*np.cumsum(f*v*(1-.02*np.exp(-t*25)))/R
    x=np.sin(ph)+.32*np.sin(2*ph)+.16*np.sin(3*ph)+.05*np.sin(4*ph)
    n=bp(rng.normal(size=len(t)),f*.8,f*3.2); x+=.35*n
    e=np.minimum(1,t/a)*np.minimum(1,(s-t)/.16); x*=e; return x/np.abs(x).max()
ir_t=T(1.5); IR=lp(rng.normal(size=len(ir_t)),4200)*np.exp(-ir_t*4.6); IR/=np.sqrt((IR**2).sum())
def yard(x,w=.22,tail=.9):
    x=np.concatenate([x,np.zeros(int(tail*R))]); return x+w*fftconvolve(x,IR)[:len(x)]
# maqam Hijaz on D: D Eb F# G A Bb C
D=146.83; n=lambda k: D*2**(k/12)
H=dict(D=n(12),Eb=n(13),Fs=n(16),G=n(17),A=n(19),Bb=n(20),C=n(22),D2=n(24),Eb2=n(25),low=n(0),A0=n(7))
S={}
S['msg-drop']=yard(mix(.6,(0,drop(760),.8),(.13,drop(1180),.55)),.3,.7)
S['msg-lamp']=yard(mix(1.6,(0,brass(H['D2']),.55),(.12,brass(H['A']*2),.35)),.2,.4)
S['msg-oud']=yard(mix(1.5,(0,oud(H['Fs'],1.2),.7),(.13,oud(H['G'],1.3),.85)),.2,.4)
S['msg-ney']=yard(mix(.8,(0,ney(H['G']*2,.2,.03),.45),(.17,ney(H['A']*2,.5,.04),.55)),.35,.7)
mel=[(0,'D'),(.22,'Eb'),(.44,'Fs'),(.88,'G'),(1.1,'Fs'),(1.32,'Eb'),(1.54,'D'),(1.98,'A'),(2.42,'G'),(2.64,'Fs'),(2.86,'Eb'),(3.08,'D')]
S['ring-oud']=yard(mix(4.2,*[(a,oud(H[k],1.3,.75),.75) for a,k in mel],*[(a,oud(H['low'],1.8,.4),.55) for a in (0,.88,1.98,3.08)]),.16,.7)
q=.21; maq=[(0,1),(1,0),(3,0),(4,1),(6,0)]
S['ring-duff']=yard(mix(3.7,*[(q*(8*b+i),duff(bool(l)),.95 if l else .6) for b in (0,1) for i,l in maq],(q*7,duff(False),.35),(q*7.5,duff(False),.3)),.14,.5)
S['ring-yard']=yard(mix(4.0,*[(a,brass(H[k]*2,1.8),.42) for a,k in ((0,'D'),(.32,'Fs'),(.64,'G'),(.96,'A'),(1.9,'A'),(2.22,'G'),(2.54,'Fs'),(2.86,'D'))],*[(a,drop(f),.22) for a,f in ((1.35,820),(1.5,1150),(3.3,760),(3.42,1080))]),.3,.8)
S['ring-ney']=yard(mix(4.3,(0,ney(H['A']*2,.75),.6),(.72,ney(H['Bb']*2,.28,.04),.5),(.98,ney(H['A']*2,.28,.04),.5),(1.24,ney(H['G']*2,.28,.04),.5),(1.5,ney(H['Fs']*2,1.0,.05),.6),(2.6,ney(H['G']*2,.28,.04),.5),(2.86,ney(H['Fs']*2,.28,.04),.5),(3.12,ney(H['Eb']*2,.28,.04),.5),(3.38,ney(H['D']*2,.9,.05),.6)),.38,.8)
S['in-oud']=yard(mix(1,(0,oud(H['D'],.8,.3),.45),(.14,oud(H['A'],.8,.3),.45)),.2,.3)
S['out-oud']=yard(mix(1,(0,oud(H['A'],.8,.3),.4),(.14,oud(H['D'],.8,.3),.4)),.2,.3)
S['in-drop']=yard(mix(.4,(0,drop(620),.4),(.1,drop(980),.45)),.3,.4)
S['out-drop']=yard(mix(.4,(0,drop(980),.4),(.1,drop(620),.4)),.3,.4)
o=sys.argv[1]
for k,x in S.items():
    x=sosfilt(butter(2,60,'high',fs=R,output='sos'),x)
    e=int(.25*R); x[-e:]*=np.linspace(1,0,e)
    pk=.8 if k.startswith('ring') else .6 if k.startswith('msg') else .4
    x=np.tanh(x/np.abs(x).max()*1.15); x=x/np.abs(x).max()*pk
    w=wave.open(f'{o}/{k}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
    print(k,round(len(x)/R,2),'rms',round(float(np.sqrt((x**2).mean())),3),'nan' if np.isnan(x).any() else '')
