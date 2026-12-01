#!/usr/bin/env python3
"""One-time operator-only provisioning of a connected KrishiGo JSON runtime.
No web endpoint, bundled password, automatic credential generation, or overwrite.
"""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import uuid

def private_dir(path):
    if path.is_symlink() or not path.is_dir() or path.resolve()!=path or stat.S_IMODE(path.stat().st_mode)&0o077:
        raise ValueError("private directory must be real and mode 0700")
    return path

def write_new(path,doc):
    data=(json.dumps(doc,separators=(",",":"))+"\n").encode()
    fd,tmp=tempfile.mkstemp(prefix=".kg-setup-",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as fp:
            os.fchmod(fp.fileno(),0o600);fp.write(data);fp.flush();os.fsync(fp.fileno())
        # Atomic exclusive publish: never replace an existing roster or activation file.
        os.link(tmp,path)
    finally:
        os.unlink(tmp)

def provision(root,public,username,password):
    root=Path(root).resolve(strict=True);public=Path(public).resolve(strict=True)
    if not root.is_dir() or not public.is_dir() or root==public or public in root.parents or root in public.parents:
        raise ValueError("private root must be separate from the document root")
    if not (root/"api-service"/"public"/"index.php").is_file() or (root/"api-service").is_symlink():
        raise ValueError("deployed private router missing")
    if not re.fullmatch(r"[a-z][a-z0-9_.-]{2,79}",username):
        raise ValueError("invalid administrator username")
    if not 16<=len(password.encode())<=72 or "\x00" in password:
        raise ValueError("administrator password must be 16–72 UTF-8 bytes")
    state=root/"host-state"
    if state.exists() or state.is_symlink():
        raise ValueError("host-state already exists; refuse overwrite; inspect existing state privately")
    # Fail if an existing deployment uses its own account/store settings; no parallel identity store.
    if any(os.getenv(k) for k in ("KRISHIGO_STAGE_ACCOUNTS_FILE","KRISHIGO_STAGE_USERNAME","KRISHIGO_STAGE_PASSWORD_HASH","KRISHIGO_JSON_STORE_DIR")):
        raise ValueError("existing host account/store settings detected; use existing configuration")
    hashed=subprocess.run(["php","-r","$p=stream_get_contents(STDIN);echo password_hash($p,PASSWORD_DEFAULT);"],input=password.encode(),capture_output=True,check=True,timeout=15).stdout.decode().strip()
    if not hashed.startswith(("$2y$","$argon2")):raise ValueError("password hashing failed")
    state.mkdir(mode=0o700)
    private_dir(state)
    (state/"json").mkdir(mode=0o700)
    private_dir(state/"json")
    # Preserve a market store initialized before account provisioning.
    if (root/"market-state").exists() or (root/"market-state").is_symlink():
        private_dir(root/"market-state")
    else:
        (state/"markets").mkdir(mode=0o700)
        private_dir(state/"markets")
    write_new(state/"accounts.json",{"schema":1,"accounts":[{"username":username,"guid":str(uuid.uuid4()),"password_hash":hashed,"role":"admin","active":True}]})
    write_new(state/"public-library.json",{"schema":1,"enabled":True})
    # Marker last. If interrupted, no partially provisioned runtime is activated.
    write_new(state/"activation.json",{"schema":1,"active":True})
    return {"ok":True,"runtime":"connected-json","administrator_created":True,"database":"none","external_providers_enabled":False}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public-root",required=True,help="Actual PHP DOCUMENT_ROOT, not the /krishigo subdirectory")
    parser.add_argument("--admin",required=True,help="New administrator username")
    args=parser.parse_args()
    if not sys.stdin.isatty():parser.error("interactive terminal required")
    first=getpass.getpass("New administrator password: ");second=getpass.getpass("Confirm password: ")
    if first!=second:parser.error("passwords differ")
    try:
        root=Path(__file__).resolve().parents[2]
        print(json.dumps(provision(root,args.public_root,args.admin,first)))
    except (OSError,ValueError,subprocess.SubprocessError) as e:
        print("Provisioning failed: "+type(e).__name__+((": "+str(e)) if isinstance(e,ValueError) else ""),file=sys.stderr)
        return 1
    return 0
if __name__=="__main__":sys.exit(main())
