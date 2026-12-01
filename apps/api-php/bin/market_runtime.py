"""Resolve the same independent private market store as the PHP bootstrap."""
import os
from pathlib import Path
import stat

def configure(root,public,create=False):
    root=Path(root);public=Path(public)
    if root.resolve(strict=True)!=root or public.resolve(strict=True)!=public or not root.is_dir() or not public.is_dir() or root==public or public in root.parents or root in public.parents:raise ValueError("private root required")
    explicit=os.getenv("KRISHIGO_MARKET_DATA_DIR")
    independent=root/"market-state";legacy=root/"host-state/markets"
    if explicit:directory=Path(explicit)
    else:
        if any(p.is_symlink() for p in (independent,root/"host-state",legacy)):raise ValueError("unsafe market path")
        directory=independent if independent.is_dir() else legacy if legacy.is_dir() else independent
        if create and os.getenv("KRISHIGO_PUBLIC_MARKETS")!="disabled" and os.getenv("KRISHIGO_MARKET_IMPORT")!="disabled":directory.mkdir(mode=0o700,exist_ok=True)
    if directory.resolve(strict=True)!=directory or not directory.is_dir() or stat.S_IMODE(directory.stat().st_mode)&0o077 or directory==public or public in directory.parents or directory in public.parents:raise ValueError("private market store required")
    for k,v in {"KRISHIGO_MARKET_DATA_DIR":str(directory),"KRISHIGO_PUBLIC_ROOT":str(public),"KRISHIGO_MARKET_IMPORT":"enabled","KRISHIGO_MARKET_SYNC":"enabled"}.items():os.environ.setdefault(k,v)
    return directory
