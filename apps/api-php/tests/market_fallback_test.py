"""No real network calls. Test cross-language persistence and detached fixed-lane launch."""
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"bin"))
import market_import as core

def php(code,*args,env=None):
    result=subprocess.run(["php","-r",code,*map(str,args)],capture_output=True,text=True,env=env,timeout=10)
    if result.returncode:raise AssertionError(result.stderr)
    return result.stdout

class FallbackTest(unittest.TestCase):
    def test_detached_worker_and_throttle(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d);private=base/"private";public=base/"public";public.mkdir()
            directory=private/"markets";directory.mkdir(mode=0o700,parents=True)
            phpdir=private/"src/Json";phpdir.mkdir(parents=True)
            bin=private/"bin";bin.mkdir()
            shutil.copyfile(BASE/"src/Json/MarketFallback.php",phpdir/"MarketFallback.php")
            shutil.copyfile(BASE/"bin/market_launch.py",bin/"market_launch.py")
            # Stand-in worker records actual detached launch, never contacts a provider.
            (bin/"market_sync.py").write_text("import os,sys\nfrom pathlib import Path\np=Path(os.environ['KRISHIGO_MARKET_DATA_DIR'])/'test-launches'\nwith p.open('a') as f:f.write(' '.join(sys.argv[1:])+'\\n')\n")
            env={**os.environ,"KRISHIGO_MARKET_SYNC":"enabled","KRISHIGO_MARKET_IMPORT":"enabled","KRISHIGO_VISITOR_SYNC":"enabled","KRISHIGO_PYTHON_BIN":sys.executable,"KRISHIGO_OGD_API_KEY":""}
            args=(phpdir/"MarketFallback.php",directory,public)
            code=r'require $argv[1];$_SERVER["DOCUMENT_ROOT"]=$argv[3];echo \KrishiGo\Json\MarketFallback::request($argv[2],"pune",false);'
            core.atomic(directory/"local-cron-heartbeat.json",{"schema":1,"heartbeat_at":core.stamp()})
            self.assertEqual(php(code,*args,env=env),"queued")
            self.assertFalse((directory/"test-launches").exists())
            (directory/"local-cron-heartbeat.json").unlink()
            with (directory/"sync-worker.lock").open("a") as lock:
                fcntl.flock(lock,fcntl.LOCK_EX)
                self.assertEqual(php(code,*args,env=env),"syncing")
            self.assertEqual(php(code,*args,env=env),"queued")
            for _ in range(60):
                if (directory/"test-launches").exists():break
                time.sleep(.05)
            self.assertEqual((directory/"test-launches").read_text().splitlines(),["--visitor"])
            for _ in range(3):self.assertEqual(php(code,*args,env=env),"queued")
            self.assertEqual((directory/"test-launches").read_text().splitlines(),["--visitor"])
            self.assertTrue((directory/"pune.refresh-request").is_file())
            self.assertEqual(php(code.replace('"pune"','"national"'),*args,env=env),"not_configured")
    def test_php_report_heading_and_distinct_rows(self):
        file=BASE/"src/Json/PunePhpFallback.php"
        code=r'require $argv[1];echo \\KrishiGo\\Json\\PunePhpFallback::reportDate($argv[2],"2026-12-01");'
        code=code.replace(chr(92)*2,chr(92))
        self.assertEqual(php(code,file,"<h5>बाजारभाव - (सोमवार, 30 नोव्हें., 2026)</h5>"),"2026-11-30")
    def test_php_step_matches_python_snapshot_and_preserves_good_data(self):
        # CI must have DOM; do not skip interoperability test.
        self.assertEqual(php('echo class_exists("DOMDocument")?"yes":"no";'),"yes")
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            fixture="<table><tr><td>Onion</td><td>kg</td><td>1</td><td>10</td><td>20</td><td>15.25</td></tr></table>"
            code=r'require $argv[1];echo \KrishiGo\Json\PunePhpFallback::step($argv[2],static fn($p)=>$argv[3]);'
            file=BASE/"src/Json/PunePhpFallback.php"
            self.assertEqual(php(code,file,root,fixture),"imported")
            old=core.snapshot(root/"pune.json","pune")
            self.assertEqual(old["records"][0]["price"],15.25)
            self.assertEqual(old["records"][0]["arrival"],1)
            self.assertEqual(len(old["records"]),1)
            self.assertEqual(php(code,file,root,fixture),"not_due")
            (root/"pune.status.json").unlink()
            self.assertEqual(php(code,file,root,""),"failed")
            self.assertEqual(core.snapshot(root/"pune.json","pune"),old)
            (root/"pune.status.json").unlink()
            self.assertEqual(php(code,file,root,fixture),"imported")
            final=core.snapshot(root/"pune.json","pune")
            self.assertEqual(len(final["records"]),2)
            self.assertEqual(final["records"][0]["source"],"Pune APMC")
            self.assertEqual(core.publish(root,"pune",final["records"],core.stamp()),"unchanged")
if __name__=="__main__":unittest.main()
