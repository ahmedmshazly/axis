#!/usr/bin/env python3
"""Render generated brand assets with Chromium at native pixel sizes.
Uses Python Playwright and an installed Chromium; no network or runtime app.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, os, shutil, re
ROOT=Path(__file__).resolve().parents[1];app=ROOT/'public/brand';web=ROOT/'web/public/brand';art=ROOT/'web/public/art'
fonts=ROOT/'public/fonts'
faces=''.join('@font-face{font-family:"'+family+'";font-weight:'+weight+';src:url(data:font/woff2;base64,'+base64.b64encode((fonts/file).read_bytes()).decode()+') format("woff2")}' for family,weight,file in [('Inter','100 900','inter-latin-var.woff2'),('IBM Plex Mono','400','ibm-plex-mono-latin-400.woff2'),('IBM Plex Mono','500','ibm-plex-mono-latin-500.woff2')])
chrome=os.environ.get('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox']);page=b.new_page(device_scale_factor=1)
 def shot(source,target,w,h):
  page.set_viewport_size({'width':w,'height':h});page.set_content('<!doctype html><style>'+faces+'html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>'+source.read_text());page.evaluate('document.fonts.ready');page.screenshot(path=str(target),omit_background=True,animations='disabled')
 for size in [16,32,180,192,512]:
  shot(art/f'icon-{size}.svg',art/f'icon-{size}.png',size,size)
  target={16:'favicon-16.png',32:'favicon-32.png',180:'apple-touch-icon-180.png',192:'icon-192.png',512:'icon-512.png'}[size];shutil.copyfile(art/f'icon-{size}.png',app/target)
  if size in [16,32]:
   shutil.copyfile(art/f'icon-{size}.png',art/f'favicon-{size}.png');shutil.copyfile(app/target,web/target)
  if size==180:shutil.copyfile(art/'icon-180.png',art/'apple-touch-icon.png')
 shot(app/'icon-maskable-512.svg',app/'icon-maskable-512.png',512,512)
 for mode in ['light','dark']:
  shot(app/f'wordmark-{mode}.svg',app/f'wordmark-{mode}.png',320,128)
  shot(app/f'og-{mode}.svg',app/f'og-{mode}.png',1200,630);shutil.copyfile(app/f'og-{mode}.png',web/f'og-{mode}.png')
 for source in sorted((art/'og').glob('*.svg')):shot(source,source.with_suffix('.png'),1200,630)
 b.close()
print('Native-sized PNG icons, wordmarks and social cards regenerated')
