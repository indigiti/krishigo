#!/usr/bin/env python3
"""Independent gzipped budgets for KrishiGo and the separately loaded Sugar260 app."""
from __future__ import annotations
import gzip
from pathlib import Path

DIST=Path(__file__).resolve().parents[1]/'apps/web/dist'
MAX_TOTAL_JS_GZIP=400*1024
MAX_CSS_GZIP=90*1024
MAX_SINGLE_ASSET_GZIP=200*1024
# Sugar260 is a separate Next.js entrypoint; it is never loaded by KrishiGo's Vite shell.
# Enforce the same limits for each app rather than aggregating unrelated route bundles.
def measure(assets, label):
    js=[p for p in assets if p.suffix=='.js']
    css=[p for p in assets if p.suffix=='.css']
    if not js or not css:raise ValueError(f'{label}: expected JS and CSS assets')
    sizes={p:len(gzip.compress(p.read_bytes(),compresslevel=9,mtime=0)) for p in js+css}
    total_js=sum(sizes[p] for p in js)
    total_css=sum(sizes[p] for p in css)
    if total_js>MAX_TOTAL_JS_GZIP:raise ValueError(f'{label}: JS transfer budget exceeded: {total_js} > {MAX_TOTAL_JS_GZIP}')
    if total_css>MAX_CSS_GZIP:raise ValueError(f'{label}: CSS transfer budget exceeded: {total_css} > {MAX_CSS_GZIP}')
    large=[p.name for p,n in sizes.items() if n>MAX_SINGLE_ASSET_GZIP]
    if large:raise ValueError(f'{label}: Oversized individual assets: {large}')
    return {'js_files':len(js),'js_gzip_bytes':total_js,'css_gzip_bytes':total_css,'largest_gzip_asset':max(sizes.values())}

def check(dist:Path=DIST)->dict:
    if not dist.is_dir():raise ValueError('Build assets unavailable')
    assets=[p for p in dist.rglob('*') if p.is_file()]
    independent=dist/'sugar260'
    main=measure([p for p in assets if independent not in p.parents],'KrishiGo')
    if independent.exists():
        if not (independent/'index.html').is_file():raise ValueError('Sugar260 entrypoint missing')
        main['sugar260']=measure([p for p in assets if independent in p.parents],'Sugar260')
    return main

if __name__=='__main__':
    import json
    print(json.dumps(check(),indent=2))
