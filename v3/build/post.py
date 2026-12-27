"""Grade the city render: distance haze, halos from the lights, low lit cloud. Writes a tone-mapped preview."""
import bpy,sys,numpy as np
from PIL import Image
def exr(p):
    im=bpy.data.images.load(p); print(im.size[:],im.type,im.channels); a=np.empty(im.size[0]*im.size[1]*im.channels,'f'); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],-1)[::-1]
if __name__=='__main__':
    c=exr(sys.argv[1])[...,:3]; x=c*float(sys.argv[2]) if len(sys.argv)>2 else c
    x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); Image.fromarray((np.clip(x,0,1)**(1/2.2)*255).astype('uint8')).save('prev.png')
