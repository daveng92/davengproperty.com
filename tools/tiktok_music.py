# Warm, gentle background bed: soft piano arpeggios over a slow pad, F major, 72 bpm. Generated, so no licence issues.
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
SR=44100; DUR=32.6; BPM=72; beat=60/BPM; bar=4*beat
N=int(SR*DUR); L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)
def f(n): return 440*2**((n-69)/12)
def piano(freq, dur, vel):
    t=np.arange(int(SR*dur))/SR
    env=np.exp(-t*2.2)*(1-np.exp(-t*180))
    s=sum(a*np.sin(2*np.pi*freq*k*t*(1+0.0004*k)) for k,a in [(1,1),(2,.42),(3,.18),(4,.08),(5,.04)])
    return vel*env*s
def pad(freqs, dur):
    t=np.arange(int(SR*dur))/SR
    env=np.minimum(1,t/1.4)*np.minimum(1,(dur-t)/1.2)
    s=sum(np.sin(2*np.pi*fr*(1+d)*t+rng.uniform(0,6)) for fr in freqs for d in (-0.003,0,0.003))
    return env*s/len(freqs)/3
def add(sig, start, pan=0.5, g=1.0):
    i=int(start*SR); j=min(N,i+len(sig)); sig=sig[:j-i]*g
    L[i:j]+=sig*(1-pan)**.5*1.4; R[i:j]+=sig*pan**.5*1.4
# chords (MIDI): Fmaj7, Am7, Bbmaj7, Csus4->C
chords=[[53,57,60,64],[57,60,64,67],[58,62,65,69],[60,65,67,72]]
bass=[41,45,46,48]
t=0.0; c=0
while t<DUR:
    ch=chords[c%4]
    add(pad([f(n) for n in ch], bar+0.6), t, 0.5, 0.16)
    add(piano(f(bass[c%4]-12+12), bar*1.1, 0.22), t, 0.45)
    arp=[ch[0]+12,ch[1]+12,ch[2]+12,ch[3]+12,ch[2]+12,ch[1]+12,ch[2]+12,ch[3]+12]
    for k,n in enumerate(arp):
        if t+k*beat/2<DUR-0.3:
            add(piano(f(n), 2.4, 0.11*(0.85+0.3*rng.random())), t+k*beat/2+rng.uniform(0,0.012), 0.35+0.3*(k%2))
    t+=bar; c+=1
# soft lowpass, simple room reverb
sos=butter(2, 3800, fs=SR, output='sos'); L=sosfilt(sos,L); R=sosfilt(sos,R)
irt=np.arange(int(SR*2.2))/SR
for ch in ('L','R'):
    ir=rng.standard_normal(len(irt))*np.exp(-irt*2.6); ir=sosfilt(butter(1,2500,fs=SR,output='sos'),ir); ir/=np.abs(ir).sum()/6
    x=L if ch=='L' else R; wet=fftconvolve(x,ir)[:N]
    if ch=='L': L=0.72*x+0.38*wet
    else: R=0.72*x+0.38*wet
fade=np.ones(N); fi=int(1.2*SR); fo=int(2.8*SR)
fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo)**1.5
st=np.stack([L*fade,R*fade],1); st/=np.abs(st).max()/0.8
wavfile.write('__import__('sys').argv[1] if len(__import__('sys').argv)>1 else 'tiktok-music.wav'', SR, (st*32767).astype(np.int16))
print('ok', st.shape[0]/SR)
