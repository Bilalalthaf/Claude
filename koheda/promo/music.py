# Original soundtrack and sound effects for the promo, made from scratch. Usage: python3 music.py out.wav
import numpy as np,wave,sys
R=48000;N=R*30;rng=np.random.default_rng(7);L=np.zeros(N+R*3);Rt=np.zeros(N+R*3);wet=np.zeros(N+R*3)
def put(t,s,g=1,pan=0,rev=0):
    i=int(t*R)
    if i>=N:return
    e=i+len(s);e=min(e,len(L));s=s[:e-i]*g;L[i:e]+=s*np.sqrt((1-pan)/2);Rt[i:e]+=s*np.sqrt((1+pan)/2);wet[i:e]+=s*rev
T=lambda d:np.arange(int(d*R))/R
hz=lambda m:440*2**((m-69)/12)
def fft(x,lo,hi):
    F=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/R);return np.fft.irfft(F*(1/(1+(f/hi)**6))*(1-1/(1+(f/lo)**4)),len(x))
def kick():t=T(.32);return np.sin(2*np.pi*(48*t+26*(1-np.exp(-t*32))/1.6))*np.exp(-t*11)
def drum(f,d=.2,n=.25):t=T(d+.1);return (np.sin(2*np.pi*f*(t+.012*(1-np.exp(-t*60))))*np.exp(-t/d*4)+n*fft(rng.normal(size=len(t)),900,5000)*np.exp(-t*70))
def shake(d=.05):t=T(d*2.4);return fft(rng.normal(size=len(t)),6000,15000)*np.exp(-t/d*2)*np.minimum(1,t*300)
def clap():
    t=T(.25);x=fft(rng.normal(size=len(t)),900,6500);e=np.exp(-t*24)
    for d in(.0,.012,.024):e+=1.2*np.exp(-np.maximum(0,t-d)*220)*(t>=d)
    return x*e*.6
def pluck(m,d=.7,b=.5):
    P=int(R/hz(m));n=int(d*R);buf=fft(rng.uniform(-1,1,P*2),60,7000)[:P];o=[]
    while sum(map(len,o))<n:o.append(buf.copy());buf=.996*(b*buf+(1-b)*np.roll(buf,1))
    x=np.concatenate(o)[:n];return x*np.minimum(1,(n-np.arange(n))/2000)*1.3
def mar(m,d=.5):t=T(d);f=hz(m);return (np.sin(2*np.pi*f*t)*np.exp(-t*7)+.35*np.sin(2*np.pi*3.93*f*t)*np.exp(-t*22)+.12*np.sin(2*np.pi*9.5*f*t)*np.exp(-t*45))*np.minimum(1,t*900)
def bass(m,d):t=T(d);f=hz(m);x=np.tanh(1.6*(np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)+.15*np.sin(6*np.pi*f*t)));return x*np.minimum(1,t*200)*np.exp(-t*2.6)*np.minimum(1,(d-t)*60)
def brass(ms,d=.3):
    t=T(d);x=sum(np.sin(2*np.pi*hz(m)*k*t*(1+c))/k**1.15 for m in ms for k in range(1,9) for c in(-.002,.002));return x/len(ms)*np.minimum(1,t*70)*np.minimum(1,(d-t)*18)*(.6+.4*np.exp(-t*9))
def whoosh(d=.45,up=1):
    t=T(d);n=rng.normal(size=len(t));x=np.zeros(len(t));B=9
    for k in range(B):
        c=350*2**(k*.55);pos=(k if up else B-1-k)/(B-1);x+=fft(n,c*.7,c*1.4)*np.exp(-((t/d-pos*.8-.1)/.16)**2)
    return x
def pop(f=520):t=T(.12);return np.sin(2*np.pi*(f*t+f*2.2*t**2*4))*np.exp(-t*34)
def ding(m,d=1.1):t=T(d);f=hz(m);return (np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*2.76*f*t)*np.exp(-t*5)+.25*np.sin(2*np.pi*5.4*f*t)*np.exp(-t*12))*np.exp(-t*5)
def click(f=2600):t=T(.03);return (np.sin(2*np.pi*f*t)*.5+rng.normal(size=len(t))*.5)*np.exp(-t*220)
def horn(d):t=T(d);x=sum(np.sign(np.sin(2*np.pi*f*t))*.3+np.sin(2*np.pi*f*t)*.5 for f in(415,523));return fft(x*np.minimum(1,t*90)*np.minimum(1,(d-t)*60),300,3800)
K,D1,D2,CL=kick(),drum(190),drum(320,.12),clap();E8=1/6
# D major, one chord a bar (1 second), 6/8 time
CH={'D':(38,[62,66,69]),'G':(43,[62,67,71]),'A':(45,[61,64,69]),'Bm':(35,[62,66,71]),'Em':(40,[64,67,71])}
prog=['D','D','G','A']+['D','G','D','A','Bm','G','A','D']*4
hook=[(0,74),(2,78),(3,81),(5,78),(6,79),(8,78),(9,76),(11,74), (12,78),(14,76),(15,74),(17,69),(18,73),(20,76),(21,81)]
for bar in range(30):
    t0=float(bar);intro=bar<3;old=3<=bar<6;brk=bar==24 or bar==25;full=not(intro or old or brk);last=bar==29
    root,tri=CH['Bm' if old else prog[(bar-6)%8+4] if bar>=6 else 'D']
    if old:root,tri=[(35,[62,66,71]),(35,[62,66,71]),(33,[61,64,69])][bar-3]
    if last:
        put(t0,K,.9);put(t0,CL,.5,rev=.5);put(t0,brass([62,66,69,74],.5),.2,rev=.6);put(t0,bass(38,.9),.5)
        for i,m in enumerate((74,78,81,86)):put(t0+i*.04,mar(m,.9),.3,rev=.6)
        continue
    if not brk:put(t0,K,.95 if not intro else .7)
    if full:put(t0+.5,K,.8)
    for e in range(6):
        t=t0+e*E8
        if not old:put(t,shake(.05 if e%3 else .09),(.22 if e%3 else .34)*(.6 if intro or brk else 1),.35)
        if full or intro or brk:
            if e in(2,5):put(t,D2,.42,-.35,.1)
            if e in(1,4):put(t,D1,.3,-.25,.1)
        if full and e in(2,3,5) or intro and e==3 and bar>0:
            for m in tri:put(t+rng.uniform(0,.008),pluck(m,.28),.15,.3,.1)
    if full:put(t0+.5,CL,.42,0,.25)
    if full or brk:
        for e,m in((0,root),(2,root+12),(3,root+7),(5,root+12)):put(t0+e*E8,bass(m,.3 if e%3 else .34),.4 if full else .26)
    if old:
        for h in range(4):put(t0+h*.25,bass(root,.2),.42)
        put(t0+.5,D1,.5)
        for h in range(2):put(t0+h*.5,click(1500),.3)
    if full and(bar<9 or bar%2==0 or bar>=26) and bar<29:
        pass
for start,g in((6,.34),(10,.2),(14,.22),(18,.2),(20,.24),(22,.2),(26.5,.34)):
    st=round(start*2)/2
    for e,m in hook:
        t=st+e*E8
        if t<29 and not 24<=t<26.5:put(t,mar(m,.5),g,-.15,.3);put(t,pluck(m,.35),g*.4,.2,.2)
for t,c in((6,[62,66,69,74]),(9,[62,67,71]),(14,[62,66,69]),(16.4,[64,69,73,76]),(18.5,[62,66,71]),(21.6,[62,66,69,74]),(26.5,[62,66,69,74])):put(t,brass(c,.32),.2,0,.5);put(t,CL,.3,0,.4)
# effects
for i,t in enumerate((0,)):put(t,K,.8);put(t,brass([62,66,69],.3),.2,0,.5)
for i,t in enumerate((1,1.5,2)):put(t,pop(420+i*110),.55,(-.3,.3,-.2)[i],.2)
for t in(2.8,8.75,13.75,18.25,23.75,26.25):put(t,whoosh(.5),.42,0,.2)
put(5.45,whoosh(.55,1),.6,0,.3)
for t in(3,3.75,4.5):put(t,K,1);put(t,D1,.6);put(t,CL,.4,0,.3)
for i in range(8):put(3.1+i*.25,D2,.3,(-.4,.4)[i%2]);put(3.1+i*.25,whoosh(.16),.18,(-.4,.4)[i%2])
put(6.3,horn(.11),.2,-.2,.2);put(6.48,horn(.2),.2,-.1,.2);put(28,horn(.11),.13,0,.2);put(28.18,horn(.17),.13,0,.2)
for i in range(4):put(10.5+(.0,.035,.075,.09)[i],click((3000,1700,2400,1200)[i]),.8,0,.2)
put(10.8,ding(86,.8),.2,.1,.4);put(10.92,ding(90,.8),.2,.1,.4)
for i in range(11):put(12.06+i/13,click(2000+rng.uniform(-300,300)),.38,.15)
put(13.36,click(900),.7);put(13.37,pop(300),.35)
for i in range(26):put(14.2+2.2*(1-(1-i/26)**.33),click(1500+i*70),.22,(-.25,.25)[i%2])
put(16.4,K,.9);put(16.4,ding(93,1),.14,0,.5)
for i,t in enumerate((19,19.25,19.5,20,20.5)):put(t,pop(400+i*70),.5,0,.15)
put(21,whoosh(.6),.5,0,.2);put(21.7,ding(86,1),.22,0,.4);put(21.8,ding(93,1),.2,0,.4)
put(25,click(900),.7);put(25,pop(320),.4)
t=T(.42);tone=(np.sin(2*np.pi*440*t)+np.sin(2*np.pi*480*t))*(.6+.4*np.sin(2*np.pi*22*t))*np.minimum(1,t*80)*np.minimum(1,(.42-t)*60)
for s in(25.12,25.8):put(s,tone,.13,0,.25)
put(27.5,ding(90,1),.18,0,.4)
# small room, gentle limiting, fade at the end
n=int(.9*R);tt=np.arange(n)/R
def rev(s):
    ir=np.random.default_rng(s).normal(size=n)*np.exp(-tt*7);ir=fft(ir,250,6500);ir/=np.sqrt((ir**2).sum());M=len(wet)+n;return np.fft.irfft(np.fft.rfft(wet,M)*np.fft.rfft(ir,M),M)[:len(wet)]
mixd=np.stack([L+rev(1)*.55,Rt+rev(2)*.55])[:,:N];mixd=np.tanh(mixd*1.15/np.percentile(np.abs(mixd),99.8)*.8);f=np.ones(N);k=int(.35*R);f[-k:]=np.linspace(1,0,k)**1.5
o=(mixd*f*.92*32767).astype('<i2').T
w=wave.open(sys.argv[1],'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(R);w.writeframes(o.tobytes());w.close()
