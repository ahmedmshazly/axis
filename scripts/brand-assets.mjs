import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markSvg, markPlate } from '../web/src/art/mark.mjs';
import { STATIC } from '../web/src/art/palette.mjs';
import { ogSvg } from '../web/src/art/og.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'public/brand'), web=path.join(root,'web/public/brand');
const check=process.argv.includes('--check');
function write(dir,name,svg){const f=path.join(dir,name);if(check){if(fs.readFileSync(f,'utf8')!==svg)throw Error(`Stale ${f}`);}else fs.writeFileSync(f,svg);}
for(const dir of [out,web]) write(dir,'favicon.svg',markPlate({size:64,cut:'small',palette:'light'}));
for(const mode of ['light','dark']) {
  write(out,`logomark-${mode}.svg`,markSvg({size:64,cut:'display',palette:mode,accentPeriod:true,title:'Axis'}));
  write(out,`og-${mode}.svg`,ogSvg({title:'Turns a scattered day into one clear next step.',kicker:'Axis',path:'/',motif:'converge'},{palette:mode}));
}
write(out,'logomark-mono.svg',markSvg({size:64,cut:'display',tone:STATIC.light.ink,title:'Axis'}));
for(const size of [16,32,180,192,512]) write(out,`icon-${size}.svg`,markPlate({size,palette:'light'}));
write(out,'icon-maskable-512.svg',markPlate({size:512,maskable:true,palette:'light'}));
console.log('App and mirrored brand SVGs '+(check?'verified':'generated'));
