import io,os,re,sys,json,time,threading,pickle
import requests, pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
B="https://overturemaps-us-west-2.s3.amazonaws.com/"; REL="release/2026-12-16.0/"
loc=threading.local()
def ses():
    if not hasattr(loc,"s"): loc.s=requests.Session()
    return loc.s
def rng(key,a,b):
    for i in range(6):
        try:
            r=ses().get(B+key,headers={"Range":f"bytes={a}-{b-1}"},timeout=60)
            if r.status_code==206 and len(r.content)==b-a: return r.content
        except Exception as e: err=e
        time.sleep(0.5*2**i)
    raise RuntimeError(f"{key} {a}-{b}")
def ls(p):
    t=requests.get(B,params={"list-type":2,"prefix":REL+p+"/"},timeout=60).text
    return list(zip(re.findall("<Key>(.*?)</Key>",t),[int(x) for x in re.findall(r"<Size>(\d+)</Size>",t)]))
class RF(io.RawIOBase):
    """Datei über HTTP-Bereiche mit vorgeladenen Blöcken."""
    def __init__(s,key,size): s.k=key; s.n=size; s.p=0; s.c=[]
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s): return s.p
    def size(s): return s.n
    def load(s,a,b): s.c.append((a,rng(s.k,a,b)))
    def read(s,n=-1):
        if n is None or n<0: n=s.n-s.p
        for a,d in s.c:
            if a<=s.p and s.p+n<=a+len(d): r=d[s.p-a:s.p-a+n]; s.p+=len(r); return r
        r=rng(s.k,s.p,s.p+n) if n else b""; s.p+=len(r); return r
def foot(key,size):
    d=rng(key,size-8,size); n=int.from_bytes(d[:4],"little"); return pq.read_metadata(io.BytesIO(b"PAR1"+rng(key,size-8-n,size)))
if __name__=="__main__":
    t=time.time(); out={}
    for p in ["theme=transportation/type=segment","theme=base/type=water","theme=base/type=land_use","theme=base/type=land","theme=divisions/type=division"]:
        L=ls(p); 
        def one(x):
            m=foot(*x); names=[m.schema.column(i).path for i in range(m.num_columns)]; ix={n:i for i,n in enumerate(names)}; g=[]
            for r in range(m.num_row_groups):
                rg=m.row_group(r); f=lambda n:rg.column(ix[n]).statistics
                g.append((f("bbox.xmin").min,f("bbox.xmax").max,f("bbox.ymin").min,f("bbox.ymax").max,rg.num_rows))
            return x[0],x[1],g,names
        with ThreadPoolExecutor(16) as ex: out[p]=list(ex.map(one,L))
        print(p,len(L),sum(len(x[2]) for x in out[p]),round(time.time()-t,1),out[p][0][3] if "segment" in p or "type=water" in p else "",flush=True)
        pickle.dump(out,open("idx.pkl","wb"))
