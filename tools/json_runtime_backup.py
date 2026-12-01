#!/usr/bin/env python3
"""Offline snapshots of the known private JSON workflow runtime, not credentials or sessions."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import tempfile

DATA = re.compile(r'^(?:workflow-(?:marketplace|buyers|community|plant|services|editorial|farm-fields|farm-activity|source-(?:news|knowledge|schemes|learning|finance)|board-(?:request-)?(?:9|10|12|13|15|17|19|22|24)|module-(?:[1-9]|1[0-9]|2[0-5])|input-(?:products|sources|soil|applications|plans|suppliers|offers|enquiries|ocr|regulatory|recalls|expert|watches))-(?:state|last-good|journal)\.json|workflow-(?:marketplace|buyers|community|plant|services|editorial|farm-fields|farm-activity|source-(?:news|knowledge|schemes|learning|finance)|board-(?:request-)?(?:9|10|12|13|15|17|19|22|24)|module-(?:[1-9]|1[0-9]|2[0-5])|input-(?:products|sources|soil|applications|plans|suppliers|offers|enquiries|ocr|regulatory|recalls|expert|watches))\.initialized|modules-(?:state|last-good|previous)\.json|modules\.initialized|safe-jobs-(?:state|last-good)\.json|safe-jobs\.initialized|trade-ledger\.json|trade-ledger\.initialized|(?:fpo|recognition)-ledger\.json|(?:fpo|recognition)-ledger\.initialized)$')
MAX_BYTES = 2_000_000
MAX_FILES = 256

def read_file(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_BYTES:
        raise ValueError('Unsafe runtime file: '+path.name)
    data=path.read_bytes()
    if path.suffix=='.json':
        doc=json.loads(data)
        if not isinstance(doc,dict) or doc.get('schema')!=1:
            raise ValueError('Invalid JSON schema: '+path.name)
    elif data.strip()!=b'1':
        raise ValueError('Invalid initialization marker: '+path.name)
    return data

def safe_paths(source,dest):
    if source.is_symlink() or dest.is_symlink():
        raise ValueError('Symlink directory not allowed')
    source=source.resolve(strict=True);dest=dest.resolve()
    if not source.is_dir() or dest.exists() or source in dest.parents or dest in source.parents:
        raise ValueError('Use separate source and new destination directories')
    if not dest.parent.is_dir():
        raise ValueError('Destination parent must exist')
    return source,dest

def write_private(path,data):
    with path.open('xb') as out:
        os.fchmod(out.fileno(),0o600)
        out.write(data);out.flush();os.fsync(out.fileno())

def build(source,dest,restore=False):
    source,dest=safe_paths(Path(source),Path(dest))
    if restore:
        raw=(source/'manifest.json')
        if raw.is_symlink() or not raw.is_file() or raw.stat().st_size>MAX_BYTES:
            raise ValueError('Invalid backup manifest')
        manifest=json.loads(raw.read_bytes())
        if not isinstance(manifest,dict) or manifest.get('schema')!=1 or not isinstance(manifest.get('files'),dict):
            raise ValueError('Invalid backup manifest')
        names=manifest['files']
        if len(names)>MAX_FILES or set(p.name for p in source.iterdir())!=set(names)|{'manifest.json'}:
            raise ValueError('Unexpected files in backup')
    else:
        names={}
        for item in source.iterdir():
            if item.is_symlink() or not item.is_file():
                raise ValueError('Unexpected runtime entry: '+item.name)
            if item.name.endswith('.lock') or item.name == 'account-rate.json':
                continue
            if not DATA.fullmatch(item.name):
                raise ValueError('Unrecognized runtime file; isolate storage first: '+item.name)
            names[item.name]=None
        if len(names)>MAX_FILES:
            raise ValueError('Too many files')
    if not names:
        raise ValueError('Empty runtime snapshot')
    scratch=Path(tempfile.mkdtemp(prefix='.kg-snapshot-',dir=dest.parent))
    try:
        files={}
        for name,expected in sorted(names.items()):
            if not DATA.fullmatch(name):
                raise ValueError('Unexpected filename')
            data=read_file(source/name)
            meta={'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
            if restore and meta!=expected:
                raise ValueError('Checksum mismatch: '+name)
            write_private(scratch/name,data);files[name]=meta
        if not restore:
            manifest={'schema':1,'created_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':files}
            write_private(scratch/'manifest.json',json.dumps(manifest,sort_keys=True,indent=2).encode())
        if dest.exists():
            raise ValueError('Destination already exists')
        # Operator must use a trusted private parent with no concurrent writers.
        scratch.rename(dest)
        return len(files)
    finally:
        if scratch.exists():shutil.rmtree(scratch)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['backup','restore'])
    p.add_argument('source',type=Path);p.add_argument('destination',type=Path)
    p.add_argument('--offline',action='store_true',help='Confirm all PHP and job writers are stopped')
    args=p.parse_args()
    if not args.offline:p.error('Stop all writers and supply --offline')
    try: count=build(args.source,args.destination,args.action=='restore')
    except (OSError,ValueError) as e:p.error(str(e))
    print(json.dumps({'ok':True,'files':count,'action':args.action,'host_acceptance':False}))
if __name__=='__main__':main()
