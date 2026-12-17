import json, os, collections, sys
import numpy as np

CLASSES = ["Clean","Bird-Drop","Dusty","Snow-Covered","Electrical-Damage","Physical-Damage"]
DIRMAP = {"Clean":"Clean","Bird-Drop":"Bird-Drop","Bird-drop":"Bird-Drop","Dusty":"Dusty","Snow":"Snow-Covered",
          "Snow-Covered":"Snow-Covered","Electrical-Damage":"Electrical-Damage","Electrical-damage":"Electrical-Damage",
          "Physical-Damage":"Physical-Damage"}
RF_NAMES=['Bird-drop','Defective','Dusty','Electrical-Damage','Non-Defective','Physical-Damage','Snow']
RF_SPEC=['Bird-drop','Dusty','Electrical-Damage','Physical-Damage','Snow']

def label_from_dir(path, root):
    rel=os.path.relpath(path, root).split(os.sep)[0]
    return DIRMAP.get(rel)

def roboflow_label(path):
    lp=os.path.join(os.path.dirname(os.path.dirname(path)),'labels',os.path.splitext(os.path.basename(path))[0]+'.txt')
    present=collections.Counter()
    if os.path.exists(lp):
        for line in open(lp):
            p=line.split()
            if p: present[RF_NAMES[int(float(p[0]))]]+=1
    spec=[c for c in RF_SPEC if c in present]
    if len(spec)==1: return DIRMAP[spec[0]]
    if len(spec)==0 and present.get('Non-Defective'): return "Clean"
    return None

def ham(a,b): return bin(a^b).count("1")

def main():
    H=json.load(open('/tmp/work/hashes.json'))
    items=[]
    roots={"uci":"/tmp/ds/Solar_Panel_Fault_Dataset",
           "hassan":"/tmp/ds2/muhammadhassan82_solar-panel-fault-detection-dataset-hassan/Faulty_solar_panel"}
    for src,rows in H.items():
        for r in rows:
            if 'dhash' not in r: continue
            lab = roboflow_label(r['path']) if src==a.roboflow_source else label_from_dir(r['path'], roots.get(src,"/"))
            if lab is None: continue
            items.append({"path":r['path'],"source":src,"label":lab,"dhash":r['dhash'],"md5":r['md5']})
    print("candidates:", len(items), collections.Counter(i['source'] for i in items))

    # union-find over exact md5 and dHash<=4 (16-bit prefix buckets, +-1)
    parent=list(range(len(items)))
    def find(x):
        while parent[x]!=x:
            parent[x]=parent[parent[x]]; x=parent[x]
        return x
    def union(a,b):
        ra,rb=find(a),find(b)
        if ra!=rb: parent[rb]=ra

    by_md5=collections.defaultdict(list)
    for i,it in enumerate(items): by_md5[it['md5']].append(i)
    for k,v in by_md5.items():
        for j in v[1:]: union(v[0],j)

    buckets=collections.defaultdict(list)
    for i,it in enumerate(items): buckets[it['dhash']>>48].append(i)
    pairs=0
    for i,it in enumerate(items):
        p=it['dhash']>>48
        for off in (-1,0,1):
            for j in buckets.get(p+off,()):
                if j<=i: continue
                if ham(it['dhash'],items[j]['dhash'])<=4:
                    union(i,j); pairs+=1
        if i%1000==0: print("scan",i,flush=True)

    clusters=collections.defaultdict(list)
    for i in range(len(items)): clusters[find(i)].append(i)
    print("clusters:",len(clusters),"from",len(items),"images")

    # representative + conflict handling
    out=[]; conflicts=0; dropped_conflict=0
    pref={s:i for i,s in enumerate(["uci","hassan",a.roboflow_source])}
    for cid,idxs in clusters.items():
        labs=collections.Counter(items[i]['label'] for i in idxs)
        if len(labs)>1:
            conflicts+=1
            # keep the majority label only if it covers >=70% of the cluster
            top,n=labs.most_common(1)[0]
            if n/len(idxs) < 0.7:
                dropped_conflict+=len(idxs); continue
            lab=top
        else:
            lab=idxs and items[idxs[0]]['label']
        rep=sorted(idxs, key=lambda i:(pref[items[i]['source']], items[i]['path']))[0]
        out.append({"path":items[rep]['path'],"source":items[rep]['source'],"label":lab,
                    "cluster":cid,"cluster_size":len(idxs)})
    print("label-conflict clusters:",conflicts,"images dropped from ambiguous clusters:",dropped_conflict)
    print("clean corpus:",len(out))
    print("by class:",collections.Counter(o['label'] for o in out))
    print("by source:",collections.Counter(o['source'] for o in out))
    json.dump({"classes":CLASSES,"items":out}, open(a.out,'w'))

if __name__=="__main__": main()
