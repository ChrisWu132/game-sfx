"""Build public/sounds and public/index.json from Kenney's CC0 audio packs.
usage: python3 build.py <folder holding the unzipped packs>   (needs numpy, ffmpeg)
Each file: leading silence trimmed, loudness evened out, saved as MP3."""
import sys,os,re,json,glob,subprocess
import numpy as np
from concurrent.futures import ThreadPoolExecutor
SRC=sys.argv[1]; ROOT=os.path.dirname(os.path.abspath(__file__)); OUT=ROOT+"/public/sounds"; SR=44100
EV=json.load(open(ROOT+"/events.json"))["events"]
def words(s): return re.sub(r"[_\-]+"," ",re.sub(r"(?<=[a-z])(?=[A-Z])"," ",s)).lower()
def one(f):
    pack=f[len(SRC):].strip("/").split("/")[0]; name=os.path.splitext(os.path.basename(f))[0]; stem=f"{pack}/{name}"
    a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
    peak=float(abs(a).max()); loud=np.where(abs(a)>peak*.02)[0]; lead=max(0,loud[0]/SR-.004)
    n=min(int(SR*.05),len(a)); rms=float(np.sqrt(np.convolve(a*a,np.ones(n)/n,"same").max()))
    gain=min(-14-20*np.log10(rms),-1.5-20*np.log10(peak))
    os.makedirs(f"{OUT}/{pack}",exist_ok=True)
    b=(a[int(lead*SR):]*10**(gain/20)).astype(np.float32).tobytes()
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-c:a","libmp3lame","-q:a","3",f"{OUT}/{stem}.mp3"],input=b,check=True)
    return {"id":stem,"words":words(name),"seconds":round(len(a)/SR-lead,2)}
if __name__=="__main__":
    F=[f for f in sorted(glob.glob(SRC+"/**/*.ogg",recursive=True)) if "Preview" not in f]
    with ThreadPoolExecutor(8) as e: R=list(e.map(one,F))
    ids={r["id"] for r in R}
    assert len(ids)==len(F),"duplicate names"
    for ev,m in EV.items():
        for st,p in m.items():
            if st!="words" and p and not p.startswith("opengameart/"): assert any(i==p or re.fullmatch(re.escape(p)+r"[-_]?\d*",i) for i in ids),(ev,st,p)
    json.dump(R,open(ROOT+"/public/index.json","w"),separators=(",",":")); print(len(R),"sounds. Now run build-more.py")
