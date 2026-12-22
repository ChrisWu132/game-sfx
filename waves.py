"""Real loudness shape of every sound, drawn on the page. Needs numpy and ffmpeg.
usage: python3 waves.py        Writes public/waves.json"""
import json, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np
def shape(i):
    a = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", f"public/sounds/{i}.mp3", "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], capture_output=True, check=True).stdout, "<f4")
    m = np.array([np.sqrt((c ** 2).mean()) if len(c) else 0 for c in np.array_split(a, 22)]); return [int(round(v)) for v in (m / (m.max() + 1e-9)) ** .6 * 99]
ids = [s["id"] for s in json.load(open("public/index.json"))]
with ThreadPoolExecutor(8) as ex: json.dump(dict(zip(ids, ex.map(shape, ids))), open("public/waves.json", "w"), separators=(",", ":"))
