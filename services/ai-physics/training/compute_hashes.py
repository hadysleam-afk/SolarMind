import os, json, hashlib, sys
import numpy as np
from PIL import Image

EXTS=(".jpg",".jpeg",".png",".bmp",".webp")
def imgs(root):
    out=[]
    for dp,_,fs in os.walk(root):
        for f in fs:
            if f.lower().endswith(EXTS): out.append(os.path.join(dp,f))
    return sorted(out)

def dhash(path, hs=8):
    im=Image.open(path).convert("L").resize((hs+1,hs), Image.BILINEAR)
    a=np.asarray(im,dtype=np.int16)
    bits=(a[:,1:]>a[:,:-1]).flatten()
    v=0
    for b in bits: v=(v<<1)|int(b)
    return v

def phash(path, hs=8):
    # simple DCT-based pHash using numpy
    im=Image.open(path).convert("L").resize((32,32), Image.BILINEAR)
    a=np.asarray(im,dtype=np.float32)
    d=np.fft.rfft2(a)  # cheap surrogate: use FFT magnitudes as a coarse fingerprint
    m=np.abs(d[:8,:8])
    med=np.median(m)
    bits=(m>med).flatten()
    v=0
    for b in bits: v=(v<<1)|int(b)
    return v

def md5(path):
    h=hashlib.md5()
    with open(path,"rb") as fh:
        for chunk in iter(lambda: fh.read(1<<20), b""): h.update(chunk)
    return h.hexdigest()

import argparse
ap=argparse.ArgumentParser(description="Hash every image in each source so duplicates can be found across sources.")
ap.add_argument("--source", action="append", required=True, metavar="NAME=DIR",
                help="source name and directory, repeatable, e.g. --source uci=/data/uci")
ap.add_argument("--out", default="hashes.json")
args=ap.parse_args()
SOURCES=dict(s.split("=",1) for s in args.source)
res={}
for name,root in SOURCES.items():
    files=imgs(root); rows=[]
    for i,p in enumerate(files):
        try:
            rows.append({"path":p,"dhash":dhash(p),"phash":phash(p),"md5":md5(p)})
        except Exception as e:
            rows.append({"path":p,"error":str(e)})
        if i%200==0: print(name,i,len(files),flush=True)
    res[name]=rows
    print("done",name,len(rows),flush=True)
json.dump(res,open(args.out,"w"))
print("ALLDONE")
