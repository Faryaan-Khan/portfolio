"""Small stand-in: lists the parameters of a compiled .oso file for Blender's script node."""
from types import SimpleNamespace as N
class _B:
    FLOAT='FLOAT'; INT='INT'; STRING='STRING'
    def __init__(s,v): s.v=v
    def __eq__(s,o): return s.v==(o.v if isinstance(o,_B) else o)
class _S(_B): COLOR='COLOR'; POINT='POINT'; VECTOR='VECTOR'; NORMAL='NORMAL'; NOXFORM='NOXFORM'
class _A(_B): SCALAR='SCALAR'; VEC3='VEC3'
class OSLQuery:
    def __init__(self,path):
        self.parameters=[]
        for l in open(path):
            p=l.split('\t'); h=p[0].split()
            if h and h[0] in('param','oparam'):
                w=l.split('%')[0].split(); ty,name=w[1],w[2]
                vals=[]
                for x in w[3:]:
                    try: vals.append(float(x))
                    except ValueError: break
                n=3 if ty in('color','point','vector','normal') else 1; vals=(vals+[0]*3)[:n]
                v=tuple(vals) if n==3 else (int(vals[0]) if ty=='int' else vals[0])
                t=N(basetype=_B('INT' if ty=='int' else 'FLOAT'),vecsemantics=_S(ty.upper() if n==3 else 'NOXFORM'),aggregate=_A('VEC3' if n==3 else 'SCALAR'),arraylen=0)
                self.parameters.append(N(name=name,isoutput=h[0]=='oparam',isclosure=False,varlenarray=False,isstruct=False,type=t,value=v,metadata=[]))
