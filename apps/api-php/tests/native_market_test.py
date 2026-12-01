import sys,unittest,tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
from native_market import pune,national
import market_import as core
class NativeTests(unittest.TestCase):
 def test_pune_parser_and_incremental_history(self):
  html="<table><tr><td>Onion</td><td>kg</td><td>5</td><td>10</td><td>20</td><td>15</td></tr></table>"
  self.assertEqual(len(pune.CONFIG["markets"]),19)
  with tempfile.TemporaryDirectory() as d:
   root=Path(d)
   def result(feed,previous):return ("2025-01-01",pune.parse_rate_table(html,feed,"2025-01-01"),"test")
   with patch.object(pune,"find_latest_populated",side_effect=result):
    core.run(root,"pune");core.run(root,"pune")
   self.assertEqual(len(core.snapshot(root/"pune.json","pune")["records"]),2)
   self.assertEqual(core.snapshot(root/"pune.json","pune")["records"][0]["arrival"],5)
   with patch.object(pune,"find_latest_populated",return_value=None):
    with self.assertRaises(ValueError):core.run(root,"pune")
   self.assertEqual(len(core.snapshot(root/"pune.json","pune")["records"]),2)
 def test_national_directory(self):
  raw={"state":"Maharashtra","district":"Pune","market":"Test Market","commodity":"Onion","arrival_date":"01/01/2025","min_price":"100","max_price":"200","modal_price":"150"}
  with tempfile.TemporaryDirectory() as d,patch.object(national,"retrieve",return_value=[raw]):
   root=Path(d);self.assertEqual(core.native_national(root),1)
   directory=core.read(root/"national-directory.json")
   mid=directory["markets"][0]["market_id"]
   self.assertEqual(core.snapshot(root/(mid+".json"),mid)["records"][0]["price_type"],"modal")
if __name__=="__main__":unittest.main()
