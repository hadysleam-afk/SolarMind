import argparse, json, os, random, time, collections
import numpy as np, torch, torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import transforms, models
from PIL import Image

CLASSES = ["Clean","Bird-Drop","Dusty","Snow-Covered","Electrical-Damage","Physical-Damage"]

class DS(Dataset):
    def __init__(self, items, tf): self.items=items; self.tf=tf
    def __len__(self): return len(self.items)
    def __getitem__(self,i):
        it=self.items[i]
        img=Image.open(it['path']).convert("RGB")
        return self.tf(img), CLASSES.index(it['label'])

def tf_train(size):
    return transforms.Compose([
        transforms.RandomResizedCrop(size, scale=(0.55,1.0), ratio=(0.7,1.4)),
        transforms.RandomHorizontalFlip(),
        transforms.RandAugment(num_ops=2, magnitude=9),
        transforms.ColorJitter(0.3,0.3,0.2),
        transforms.ToTensor(),
        transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225]),
        transforms.RandomErasing(p=0.25, scale=(0.02,0.15)),
    ])

def tf_eval(size):
    return transforms.Compose([
        transforms.Resize(int(size*1.14)), transforms.CenterCrop(size),
        transforms.ToTensor(),
        transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225]),
    ])

def make_model(ncls=6):
    m=models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.IMAGENET1K_V1)
    m.classifier[3]=nn.Linear(m.classifier[3].in_features, ncls)
    return m

def split_indomain(items, seed=42, frac_val=0.15, frac_test=0.15):
    rnd=random.Random(seed)
    by=collections.defaultdict(list)
    for it in items: by[it['label']].append(it)
    tr,va,te=[],[],[]
    for c,lst in by.items():
        lst=list(lst); rnd.shuffle(lst); n=len(lst)
        nte=max(1,int(n*frac_test)); nva=max(1,int(n*frac_val))
        te+=lst[:nte]; va+=lst[nte:nte+nva]; tr+=lst[nte+nva:]
    for x in (tr,va,te): x.sort(key=lambda i:i['path'])
    return tr,va,te

def evaluate(model, loader):
    model.eval(); preds=[]; ys=[]
    with torch.no_grad():
        for x,y in loader:
            preds+=model(x).argmax(1).tolist(); ys+=y.tolist()
    return np.array(preds), np.array(ys)

def metrics(preds, ys):
    n=len(CLASSES); cm=np.zeros((n,n),dtype=int)
    for t,p in zip(ys,preds): cm[t,p]+=1
    per={}
    for i,c in enumerate(CLASSES):
        tp=cm[i,i]; fp=cm[:,i].sum()-tp; fn=cm[i,:].sum()-tp
        prec=tp/(tp+fp) if tp+fp else 0.0; rec=tp/(tp+fn) if tp+fn else 0.0
        f1=2*prec*rec/(prec+rec) if prec+rec else 0.0
        per[c]={"precision":round(float(prec),4),"recall":round(float(rec),4),"f1":round(float(f1),4),"support":int(cm[i,:].sum())}
    return {"accuracy":round(float((preds==ys).mean()),4) if len(ys) else 0.0,
            "macro_f1":round(float(np.mean([v["f1"] for v in per.values()])),4) if len(ys) else 0.0,
            "per_class":per,"confusion_matrix":cm.tolist(),"samples":int(len(ys))}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--corpus",default="corpus.json")
    ap.add_argument("--mode",default="indomain",choices=["indomain","cross"])
    ap.add_argument("--test-source",default="roboflow")
    ap.add_argument("--out",required=True)
    ap.add_argument("--epochs",type=int,default=10)
    ap.add_argument("--size",type=int,default=224)
    ap.add_argument("--batch",type=int,default=16)
    ap.add_argument("--lr",type=float,default=5e-4)
    ap.add_argument("--seed",type=int,default=42)
    a=ap.parse_args()
    os.makedirs(a.out,exist_ok=True)
    torch.manual_seed(a.seed); random.seed(a.seed); torch.set_num_threads(1)

    items=json.load(open(a.corpus))["items"]
    if a.mode=="indomain":
        tr,va,te=split_indomain(items,seed=a.seed)
    else:
        tr=[i for i in items if i['source']!=a.test_source]
        va=[i for i in tr if i['source']=='hassan'][:200]   # small val slice from a training source
        tr=[i for i in tr if i not in va]
        te=[i for i in items if i['source']==a.test_source]
    print(f"mode={a.mode} train={len(tr)} val={len(va)} test={len(te)}",flush=True)
    print("train classes", collections.Counter(i['label'] for i in tr),flush=True)
    print("test classes", collections.Counter(i['label'] for i in te),flush=True)
    json.dump({"train":[i['path'] for i in tr],"val":[i['path'] for i in va],"test":[i['path'] for i in te]},
              open(os.path.join(a.out,"splits.json"),"w"))

    tl=DataLoader(DS(tr,tf_train(a.size)),batch_size=a.batch,shuffle=True,num_workers=0)
    vl=DataLoader(DS(va,tf_eval(a.size)),batch_size=a.batch,shuffle=False)
    tel=DataLoader(DS(te,tf_eval(a.size)),batch_size=a.batch,shuffle=False)

    model=make_model()
    cnt=collections.Counter(i['label'] for i in tr)
    w=[len(tr)/(len(CLASSES)*max(1,cnt[c])) for c in CLASSES]
    crit=nn.CrossEntropyLoss(weight=torch.tensor(w,dtype=torch.float),label_smoothing=0.05)
    opt=torch.optim.AdamW(model.parameters(),lr=a.lr,weight_decay=0.02)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs)
    best=-1; hist=[]
    for ep in range(a.epochs):
        model.train(); t0=time.time(); run=0; n=0
        for x,y in tl:
            opt.zero_grad(); out=model(x); loss=crit(out,y); loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),5.0); opt.step()
            run+=loss.item()*x.size(0); n+=x.size(0)
        sched.step()
        vp,vy=evaluate(model,vl); vm=metrics(vp,vy)
        hist.append({"epoch":ep+1,"train_loss":round(run/n,4),"val_acc":vm["accuracy"]})
        print(f"epoch {ep+1}/{a.epochs} loss={run/n:.4f} val_acc={vm['accuracy']:.4f} {time.time()-t0:.0f}s",flush=True)
        if vm["accuracy"]>best:
            best=vm["accuracy"]
            torch.save({"model":model.state_dict(),"size":a.size,"val_acc":vm["accuracy"],"epoch":ep+1,
                        "mode":a.mode,"test_source":a.test_source}, os.path.join(a.out,"best.pt"))
    ck=torch.load(os.path.join(a.out,"best.pt"),map_location="cpu")
    model.load_state_dict(ck["model"]); model.eval()
    tp,ty=evaluate(model,tel); tm=metrics(tp,ty)
    print("BEST epoch",ck["epoch"],"val",ck["val_acc"],flush=True)
    print("TEST",tm["accuracy"],tm["macro_f1"],flush=True)
    json.dump({"mode":a.mode,"test_source":a.test_source if a.mode=="cross" else None,
               "train":len(tr),"val":len(va),"test":len(te),"val_metrics":metrics(*evaluate(model,vl)),
               "test_metrics":tm,"history":hist,"size":a.size,"epochs":a.epochs},
              open(os.path.join(a.out,"metrics.json"),"w"),indent=1)
    print("DONE",flush=True)

if __name__=="__main__": main()
