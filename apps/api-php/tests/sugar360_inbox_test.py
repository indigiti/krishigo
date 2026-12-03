import os,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
import sugar360_inbox as inbox
import market_import as core
import sugar360_import as prices
class InboxTest(unittest.TestCase):
 def test_two_phase_private_import(self):
    with tempfile.TemporaryDirectory() as d,patch.dict(os.environ,{"KRISHIGO_SUGAR360_RIGHTS_REFERENCE":"test-only"}):
     root=Path(d);q=root/"sugar360-inbox";q.mkdir(mode=0o700)
     f=q/"wholesale.json";job={"dataset":"wholesale","id":"a"*32,"status":"queued_preview","text":"Date\t"+"\t".join(prices.CITIES)+"\n01/01/2025\t"+"\t".join(["5000"]*9),"unit":"quintal","tax":"inclusive","quote_date":"","public":False}
     core.atomic(f,job)
     self.assertEqual(inbox.tick(root)["status"],"previewed")
     self.assertFalse((root/"sugar360-wholesale.json").exists())
     job=core.read(f);job["status"]="queued_approval";core.atomic(f,job)
     self.assertEqual(inbox.tick(root)["status"],"imported")
     self.assertNotIn("text",core.read(f))
     self.assertFalse(core.read(root/"sugar360-wholesale.json")["public"])
     self.assertEqual(len(core.read(root/"sugar360-wholesale.json")["records"]),9)
if __name__=="__main__":unittest.main()
