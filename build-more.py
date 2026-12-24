"""Add public/sounds/opengameart: the recordings listed in more-sounds.json, all CC0 from OpenGameArt.
usage: python3 build-more.py <download folder>   (needs numpy, ffmpeg; run after build.py, then waves.py)
Same treatment as build.py, plus: silence cut at the end, long files shortened with a fade."""
import sys,os,json,shutil,subprocess,urllib.request,urllib.parse
import numpy as np
from concurrent.futures import ThreadPoolExecutor
DL=os.path.abspath(sys.argv[1]); ROOT=os.path.dirname(os.path.abspath(__file__)); OUT=ROOT+"/public/sounds/opengameart"; SR=44100
LONG={"rain","wind","water_flow","campfire","forest","crowd","applause","crickets","siren","helicopter","ocean_wave","cooking","airplane"}
EV=json.load(open(ROOT+"/events.json"))["events"]; SRC=json.load(open(ROOT+"/more-sounds.json"))
def load(p):
    f=ROOT+"/"+p
    if not p.startswith("public/"):
        f=DL+"/"+p.replace("/","__")
        if not os.path.exists(f):
            o,r,q=p.split("/",2); d=urllib.request.urlopen(f"https://raw.githubusercontent.com/{o}/{r}/HEAD/"+urllib.parse.quote(q),timeout=60).read(); open(f,"wb").write(d)
    a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32); a=a-a.mean()
    on=np.where(abs(a)>abs(a).max()*.02)[0]; return a[max(0,on[0]-176):on[-1]+2205]
def one(x):
    ev,i,s=x
    if "mix" in s:
        L=[(int(at*SR),load(p),g) for p,at,g in s["mix"]]; a=np.zeros(max(k+len(b) for k,b,_ in L))
        for k,b,g in L: a[k:k+len(b)]+=b/abs(b).max()*g
    else: a=np.array(load(s["from"]),float)
    top=int(SR*(15 if ev in LONG else 5)); f=int(SR*(1 if ev in LONG else .4)) if len(a)>top else min(220,len(a)//4)
    a=a[:top].copy(); a[-f:]*=np.linspace(1,0,f)
    n=min(int(SR*.05),len(a)); rms=np.sqrt(np.convolve(a*a,np.ones(n)/n,"same").max()); a*=min(10**(-14/20)/rms,10**(-1.5/20)/abs(a).max())
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-c:a","libmp3lame","-q:a","4",f"{OUT}/{ev}-{i}.mp3"],input=a.astype(np.float32).tobytes(),check=True)
    return {"id":f"opengameart/{ev}-{i}","words":" ".join(dict.fromkeys(f"{ev.replace('_',' ')} {EV[ev]['words']}".split())),"seconds":round(len(a)/SR,2)}
if __name__=="__main__":
    os.makedirs(DL,exist_ok=True); shutil.rmtree(OUT,ignore_errors=True); os.makedirs(OUT)
    with ThreadPoolExecutor(8) as e: R=list(e.map(one,[(ev,i,s) for ev,L in SRC.items() for i,s in enumerate(L,1)]))
    I=[s for s in json.load(open(ROOT+"/public/index.json")) if not s["id"].startswith("opengameart/")]
    json.dump(I+R,open(ROOT+"/public/index.json","w"),separators=(",",":"),ensure_ascii=False); print(len(R),"added,",len(I+R),"in all")
