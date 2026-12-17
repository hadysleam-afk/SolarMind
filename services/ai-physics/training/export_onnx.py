"""Export a trained checkpoint to ONNX, verify it with onnxruntime, and write the
model card the service reads. Usage:
    python training/export_onnx.py --run run --corpus corpus.json --out weights
"""
import argparse, json, os, sys, time
import numpy as np, torch
from torch.utils.data import DataLoader
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from train import CLASSES, DS, tf_eval, make_model, evaluate, metrics

ap=argparse.ArgumentParser()
ap.add_argument("--run", required=True)
ap.add_argument("--corpus", default="corpus.json")
ap.add_argument("--out", required=True)
ap.add_argument("--onnx-name", default="solarmind_mobilenetv3_small_v2.onnx")
a=ap.parse_args()

torch.set_num_threads(1)
ck=torch.load(os.path.join(a.run,'best.pt'),map_location='cpu')
size=ck['size']
model=make_model(); model.load_state_dict(ck['model']); model.eval()
splits=json.load(open(os.path.join(a.run,'splits.json')))
items=json.load(open(a.corpus))['items']
by_path={i['path']:i for i in items}
test=[by_path[p] for p in splits['test']]
te=DataLoader(DS(test,tf_eval(size)),batch_size=16,shuffle=False)
p,y=evaluate(model,te); m=metrics(p,y)
print("torch test",m['accuracy'],m['macro_f1'])

onnx_path=os.path.join(a.out, a.onnx_name)
torch.onnx.export(model,torch.randn(1,3,size,size),onnx_path,input_names=['input'],output_names=['logits'],
                  opset_version=17,do_constant_folding=True,dynamic_axes={'input':{0:'batch'},'logits':{0:'batch'}})
print("onnx bytes",os.path.getsize(onnx_path))
import onnxruntime as ort
sess=ort.InferenceSession(onnx_path,providers=['CPUExecutionProvider'])
mean=np.array([0.485,0.456,0.406],dtype=np.float32); std=np.array([0.229,0.224,0.225],dtype=np.float32)
def ort_predict(path):
    im=Image.open(path).convert('RGB'); w,h=im.size; short=int(round(size*1.14))
    if w<=h: nw,nh=short,max(short,int(round(h*short/w)))
    else: nh,nw=short,max(short,int(round(w*short/h)))
    im=im.resize((nw,nh),Image.BILINEAR); left,top=(nw-size)//2,(nh-size)//2
    im=im.crop((left,top,left+size,top+size))
    a=(np.asarray(im,dtype=np.float32)/255.0-mean)/std
    a=np.transpose(a,(2,0,1))[None].astype(np.float32)
    lo=sess.run(None,{'input':a})[0][0]; e=np.exp(lo-lo.max())
    return int(np.argmax(e/e.sum()))
t0=time.time(); op=np.array([ort_predict(i['path']) for i in test]); ms=(time.time()-t0)/len(test)*1000
om=metrics(op,y); agree=int((op==p).sum())
print("onnx test",om['accuracy'],om['macro_f1'],"agreement",agree,"/",len(y),"ms/img",round(ms,1))
json.dump({"torch":m,"onnx":om,"agreement":f"{agree}/{len(y)}","ms_per_img":round(ms,1),
           "onnx_bytes":os.path.getsize(onnx_path),"epoch":ck['epoch'],"val_acc":ck['val_acc']},
          open(os.path.join(a.run,'export.json'),'w'),indent=1)

import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
def plot(cm,title,path,acc):
    cm=np.array(cm); fig,ax=plt.subplots(figsize=(7,6)); im=ax.imshow(cm,cmap='Blues')
    ax.set_xticks(range(6)); ax.set_yticks(range(6))
    ax.set_xticklabels(CLASSES,rotation=45,ha='right'); ax.set_yticklabels(CLASSES)
    ax.set_xlabel('Predicted'); ax.set_ylabel('Actual'); ax.set_title(f"{title}\nacc={acc*100:.2f}%")
    for i in range(6):
        for j in range(6):
            ax.text(j,i,str(cm[i,j]),ha='center',va='center',color='white' if cm[i,j]>cm.max()/2 else 'black')
    fig.colorbar(im); fig.tight_layout(); fig.savefig(path,dpi=130); print("wrote",path)
os.makedirs(os.path.join(a.out, '..', '..', '..', 'docs', 'assets'), exist_ok=True)
plot(m['confusion_matrix'],"held-out test (deduplicated corpus)",
     os.path.join(a.out, '..', '..', '..', 'docs', 'assets', 'confusion-matrix-v2-indomain.png'), m['accuracy'])
print("DONE")
