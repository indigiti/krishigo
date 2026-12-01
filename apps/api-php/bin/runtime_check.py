#!/usr/bin/env python3
"""Run privately as the application user. No account details or secret values printed."""
import argparse,json,os,stat,sys
from pathlib import Path
def inspect(root,public):
    result={}
    result["private_root_outside_document_root"]=root!=public and public not in root.parents and root not in public.parents
    result["private_router_present"]=(root/"api-service/public/index.php").is_file()
    state=root/"host-state"
    def safe(p,dir=False):
        try:return not p.is_symlink() and p.resolve()==p and (p.is_dir() if dir else p.is_file()) and stat.S_IMODE(p.stat().st_mode)&0o077==0 and os.access(p,os.R_OK|(os.W_OK|os.X_OK if dir else 0))
        except OSError:return False
    result["activation_directory_private"]=safe(state,True)
    result["activation_marker_private"]=safe(state/"activation.json")
    result["account_roster_private"]=safe(state/"accounts.json")
    result["json_directory_private_writable"]=safe(state/"json",True)
    market=Path(os.getenv("KRISHIGO_MARKET_DATA_DIR") or (root/"market-state" if (root/"market-state").is_dir() else state/"markets"))
    result["markets_directory_private_writable"]=safe(market,True) and market!=public and public not in market.parents and market not in public.parents
    try:result["activation_marker_valid"]=result["activation_marker_private"] and json.loads((state/"activation.json").read_text())=={"schema":1,"active":True}
    except (OSError,ValueError):result["activation_marker_valid"]=False
    try:
        roster=json.loads((state/"accounts.json").read_text()) if result["account_roster_private"] else {}
        result["active_admin_present"]=roster.get("schema")==1 and any(isinstance(a,dict) and a.get("role")=="admin" and a.get("active") is True and isinstance(a.get("password_hash"),str) and a["password_hash"].startswith(("$2y$","$argon2")) for a in roster.get("accounts",[]))
    except (OSError,ValueError,TypeError):result["active_admin_present"]=False
    return result
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--public-root",required=True)
    a=p.parse_args()
    root=Path(__file__).resolve().parents[2];public=Path(a.public_root).resolve()
    checks=inspect(root,public);ok=all(checks.values())
    print(json.dumps({"ok":ok,"checks":checks,"note":"Checks apply to provisioned host-state only. PHP-FPM environment overrides and hosted HTTP acceptance must be checked separately."},indent=2))
    return 0 if ok else 1
if __name__=="__main__":sys.exit(main())
