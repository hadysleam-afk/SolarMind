import argparse, json, os, random, time, sys
import torch, torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import transforms, models
from PIL import Image

CLASSES = ["Clean","Bird-Drop","Dusty","Snow-Covered","Electrical-Damage","Physical-Damage"]
DIRMAP = {"Clean":"Clean","Bird-Drop":"Bird-Drop","Dusty":"Dusty","Snow":"Snow-Covered",
          "Electrical-Damage":"Electrical-Damage","Physical-Damage":"Physical-Damage"}
SEED = 42

def build_index(root):
    items=[]
    for d in sorted(os.listdir(root)):
        p=os.path.join(root,d)
        if not os.path.isdir(p) or d not in DIRMAP: continue
        cls=DIRMAP[d]
        for f in sorted(os.listdir(p)):
            if f.lower().endswith((".jpg",".jpeg",".png",".webp",".bmp",".gif")):
                items.append((os.path.join(p,f), CLASSES.index(cls)))
    return items

def stratified_split(items, seed=SEED, frac_val=0.15, frac_test=0.15):
    rnd=random.Random(seed)
    by={i:[] for i in range(len(CLASSES))}
    for it in items: by[it[1]].append(it)
    tr,va,te=[],[],[]
    for c,lst in by.items():
        lst=list(lst); rnd.shuffle(lst)
        n=len(lst); nte=max(1,int(n*frac_test)); nva=max(1,int(n*frac_val))
        te+=lst[:nte]; va+=lst[nte:nte+nva]; tr+=lst[nte+nva:]
    for x in (tr,va,te): x.sort()
    return tr,va,te

class DS(Dataset):
    def __init__(self, items, tf): self.items=items; self.tf=tf
    def __len__(self): return len(self.items)
    def __getitem__(self,i):
        p,y=self.items[i]
        img=Image.open(p).convert("RGB")
        return self.tf(img), y

def tf_train(size):
    return transforms.Compose([
        transforms.RandomResizedCrop(size, scale=(0.65,1.0), ratio=(0.8,1.25)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.15),
        transforms.ToTensor(),
        transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225]),
    ])

def tf_eval(size):
    return transforms.Compose([
        transforms.Resize(int(size*1.14)), transforms.CenterCrop(size),
        transforms.ToTensor(),
        transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225]),
    ])

def make_model(ncls, pretrained=True):
    w = models.MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
    m = models.mobilenet_v3_small(weights=w)
    inf = m.classifier[3].in_features
    m.classifier[3] = nn.Linear(inf, ncls)
    return m

def evaluate(model, loader):
    model.eval(); correct=0; total=0; loss=0.0
    crit=nn.CrossEntropyLoss()
    with torch.no_grad():
        for x,y in loader:
            out=model(x); loss+=crit(out,y).item()*x.size(0)
            correct+=(out.argmax(1)==y).sum().item(); total+=x.size(0)
    return correct/total, loss/total

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--data",required=True,help="folder containing the six class directories")
    ap.add_argument("--out",default="run")
    ap.add_argument("--epochs",type=int,default=12)
    ap.add_argument("--size",type=int,default=224)
    ap.add_argument("--batch",type=int,default=16)
    ap.add_argument("--lr",type=float,default=5e-4)
    ap.add_argument("--max-seconds",type=float,default=110)
    a=ap.parse_args()
    os.makedirs(a.out,exist_ok=True)
    torch.manual_seed(SEED); random.seed(SEED)
    torch.set_num_threads(1)

    items=build_index(a.data)
    tr,va,te=stratified_split(items)
    json.dump({"train":tr,"val":va,"test":te},open(os.path.join(a.out,"splits.json"),"w"))
    print(f"index={len(items)} train={len(tr)} val={len(va)} test={len(te)}",flush=True)
    counts={CLASSES[i]:sum(1 for x in tr if x[1]==i) for i in range(len(CLASSES))}
    print("train_counts",counts,flush=True)

    trl=DataLoader(DS(tr,tf_train(a.size)),batch_size=a.batch,shuffle=True,num_workers=0,drop_last=False)
    val=DataLoader(DS(va,tf_eval(a.size)),batch_size=a.batch,shuffle=False,num_workers=0)

    model=make_model(len(CLASSES),pretrained=True)
    w=[len(tr)/ (len(CLASSES)*max(1,sum(1 for x in tr if x[1]==i))) for i in range(len(CLASSES))]
    crit=nn.CrossEntropyLoss(weight=torch.tensor(w,dtype=torch.float),label_smoothing=0.05)
    opt=torch.optim.AdamW(model.parameters(),lr=a.lr,weight_decay=0.01)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=a.epochs)

    state_path=os.path.join(a.out,"state.pt")
    start_ep=0; best=-1; hist=[]
    if os.path.exists(state_path):
        st=torch.load(state_path,map_location="cpu")
        model.load_state_dict(st["model"]); opt.load_state_dict(st["opt"]); sched.load_state_dict(st["sched"])
        start_ep=st["epoch"]; best=st["best"]; hist=st["hist"]
        print(f"resumed at epoch {start_ep} best_val={best:.4f}",flush=True)

    t0=time.time()
    for ep in range(start_ep,a.epochs):
        model.train(); run=0.0; n=0; ep_t=time.time()
        for bi,(x,y) in enumerate(trl):
            opt.zero_grad(); out=model(x); loss=crit(out,y); loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),5.0)
            opt.step(); run+=loss.item()*x.size(0); n+=x.size(0)
            if time.time()-t0 > a.max_seconds:
                # mid-epoch pause: save partial and exit
                torch.save({"model":model.state_dict(),"opt":opt.state_dict(),"sched":sched.state_dict(),
                            "epoch":ep,"best":best,"hist":hist,"partial":True},state_path)
                print(f"PAUSED mid-epoch {ep} at batch {bi+1}/{len(trl)} train_loss={run/max(1,n):.4f}",flush=True)
                return
        sched.step()
        vacc,vloss=evaluate(model,val)
        hist.append({"epoch":ep+1,"train_loss":run/n,"val_acc":vacc,"val_loss":vloss})
        print(f"epoch {ep+1}/{a.epochs} train_loss={run/n:.4f} val_acc={vacc:.4f} val_loss={vloss:.4f} {time.time()-ep_t:.0f}s",flush=True)
        if vacc>best:
            best=vacc
            torch.save({"model":model.state_dict(),"classes":CLASSES,"size":a.size,"val_acc":vacc,"epoch":ep+1},
                       os.path.join(a.out,"best.pt"))
        torch.save({"model":model.state_dict(),"opt":opt.state_dict(),"sched":sched.state_dict(),
                    "epoch":ep+1,"best":best,"hist":hist,"partial":False},state_path)
    json.dump(hist,open(os.path.join(a.out,"history.json"),"w"),indent=1)
    print("TRAINING_COMPLETE best_val=",round(best,4),flush=True)

if __name__=="__main__":
    main()
