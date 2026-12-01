import datetime as dt
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
import market_import as core
import market_sync as sync

class SyncTests(unittest.TestCase):
    def test_worker_due_and_cooldown(self):
        with tempfile.TemporaryDirectory() as d,patch.dict(os.environ,{"KRISHIGO_OGD_API_KEY":"","KRISHIGO_SUGAR_AUTOMATIC":"disabled"},clear=False):
            root=Path(d); calls=[]
            def runner(root,source,market=None,scheduled=False):
                key=core.partition(source,market);calls.append(key)
                core.atomic(root/(key+".status.json"),{"attempted_at":core.stamp(),"status":"failed" if key=="pune" else "imported"})
                if key!="pune":core.atomic(root/(key+".json"),{"records":[]})
                return {"status":"failed" if key=="pune" else "imported"}
            (root/"pune.refresh-request").touch()
            first=sync.tick(root,runner)
            self.assertEqual(calls,["pune"])
            self.assertEqual(first["status"],"degraded")
            self.assertFalse((root/"pune.refresh-request").exists())
            self.assertEqual(sync.tick(root,runner)["results"],{})
            self.assertTrue((root/"sync-heartbeat.json").is_file())
    def test_visitor_does_not_fake_cron_heartbeat(self):
        with tempfile.TemporaryDirectory() as d,patch.dict(os.environ,{"KRISHIGO_OGD_API_KEY":"","KRISHIGO_SUGAR_AUTOMATIC":"disabled"},clear=False):
            root=Path(d)
            def runner(*args,**kwargs):return {"status":"imported"}
            sync.tick(root,runner,visitor=True)
            self.assertFalse((root/"local-cron-heartbeat.json").exists())
            self.assertEqual(core.read(root/"sync-heartbeat.json")["trigger"],"visitor")
            sync.tick(root,runner)
            self.assertTrue((root/"local-cron-heartbeat.json").is_file())
            self.assertEqual(core.read(root/"sync-heartbeat.json")["trigger"],"cron")
    def test_sugar_requires_license_and_fixed_domain(self):
        with patch.dict(os.environ,{"KRISHIGO_SUGAR_AUTOMATIC":"enabled","KRISHIGO_SUGAR_RIGHTS_REFERENCE":"TEST ONLY","KRISHIGO_SUGAR_WHOLESALE_URL":"https://example.org/feed"},clear=False):
            with self.assertRaises(ValueError):core.sugar_url("sugar-wholesale")
            with patch.dict(os.environ,{"KRISHIGO_SUGAR_WHOLESALE_URL":"https://www.chinimandi.com/test-feed"}):
                self.assertEqual(core.sugar_url("sugar-wholesale"),"https://www.chinimandi.com/test-feed")
                with patch.dict(os.environ,{"KRISHIGO_SUGAR_RIGHTS_REFERENCE":""}):
                    with self.assertRaises(ValueError):core.sugar_url("sugar-wholesale")
if __name__=="__main__":unittest.main()
