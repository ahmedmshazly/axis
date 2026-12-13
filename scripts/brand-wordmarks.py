#!/usr/bin/env python3
"""Outline the existing shipped fonts, not a new drawing or a font export.
Requires fonttools[woff] and brotli. No fonts are downloaded or copied.
"""
from pathlib import Path
import json, subprocess, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
ROOT=Path(__file__).resolve().parents[1]
CHECK='--check' in sys.argv
palette=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {STATIC} from './web/src/art/palette.mjs'; console.log(JSON.stringify(STATIC))"],cwd=ROOT))
OUT=ROOT/'public/brand'; WEB=ROOT/'web/public/brand'
def font(path,weight):
 f=TTFont(ROOT/path)
 if 'fvar' in f:
  axes={a.axisTag:a.defaultValue for a in f['fvar'].axes}; axes['wght']=weight
  if 'opsz' in axes: axes['opsz']=24
  f=instantiateVariableFont(f,axes,inplace=True)
 return f
sans=font('public/fonts/inter-latin-var.woff2',660)
serif=font('web/public/fonts/newsreader-latin-var.woff2',400)
mono=font('public/fonts/ibm-plex-mono-latin-500.woff2',500)
def run(f,string,size,tracking,ink,accent=None):
 glyphs=f.getGlyphSet(); cmap=f.getBestCmap(); scale=size/f['head'].unitsPerEm
 x=0; paths=[]; bounds=[]
 for ch in string:
  g=glyphs[cmap[ord(ch)]]; pen=SVGPathPen(glyphs); g.draw(pen); bp=BoundsPen(glyphs);g.draw(bp)
  if bp.bounds:
   l,b,r,t=bp.bounds; bounds.append((x+l*scale,-t*scale,x+r*scale,-b*scale)); paths.append(f'<path fill="{accent if ch=="." and accent else ink}" transform="translate({x:.4f} 0) scale({scale:.8f} {-scale:.8f})" d="{pen.getCommands()}"/>')
  x+=g.width*scale+tracking
 box=(min(b[0] for b in bounds),min(b[1] for b in bounds),max(b[2] for b in bounds),max(b[3] for b in bounds))
 return ''.join(paths),box
def svg(f,mode,stacked=False,editorial=False):
 p=palette['light' if mode=='mono' else mode];ink=p['ink'];accent=ink if mode=='mono' else p['accent'];body,b=run(f,'axis.',29 if stacked else 40,-.8 if editorial else -1.2,ink,accent)
 left,top,right,bottom=b; w=right-left;h=bottom-top;body=f'<g transform="translate({6-left:.4f} {6-top:.4f})">{body}</g>'
 if stacked:
  label,lb=run(mono,'WORK WITH DIRECTION',10,.5,p['muted'] if mode!='mono' else ink);lw=lb[2]-lb[0];lh=lb[3]-lb[1];body+=f'<g transform="translate({6-lb[0]:.4f} {6+h+8-lb[1]:.4f})">{label}</g>';w=max(w,lw);h+=8+lh
 name='Axis. Work with direction' if stacked else 'Axis'
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w+12:.3f}" height="{h+12:.3f}" viewBox="0 0 {w+12:.3f} {h+12:.3f}" role="img" aria-label="{name}" ><title>{"Axis. Work with direction" if stacked else "Axis"}</title>{body}</svg>'
def write(path,value):
 if CHECK: assert path.read_text()==value, f'Stale {path}'
 else: path.write_text(value)
for mode in ['light','dark','mono']:
 for kind,f,stack in [('wordmark',sans,False),('wordmark-stacked',sans,True),('wordmark-editorial',serif,False)]:
  s=svg(f,mode,stack,kind=='wordmark-editorial');write(OUT/f'{kind}-{mode}.svg',s);write(WEB/f'{kind}-{mode}.svg',s)
print('18 outlined wordmark exports '+('verified' if CHECK else 'generated'))
