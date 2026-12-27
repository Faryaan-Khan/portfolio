"""Reader for the CC0 MakeHuman data packs."""
import gzip, json, struct, numpy as np
DT={'Float32Array':'<f4','Uint32Array':'<u4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1'}
def load(path):
    b=gzip.decompress(open(path,'rb').read()); n=struct.unpack_from('<I',b,4)[0]
    h=json.loads(b[8:8+n]); base=8+n
    # data starts at the next 4-byte boundary
    base+=(-base)%4
    return h['meta'],{a['name']:np.frombuffer(b,DT[a['type']],a['length'],base+a['offset']) for a in h['arrays']}
