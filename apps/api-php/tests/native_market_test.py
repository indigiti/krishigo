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
 def test_actual_report_heading_and_distinct_native_rows(self):
  table="<table><tr><td>Onion</td><td>kg</td><td>5</td><td>10</td><td>20</td><td>15</td></tr><tr><td>Onion</td><td>kg</td><td>9</td><td>20</td><td>40</td><td>30</td></tr></table>"
  feed=pune.CONFIG["markets"][0]
  with patch.object(pune,"today_str",return_value="2026-12-01"):
   body="<h5>बाजारभाव - (सोमवार, 30 नोव्हें., 2026)</h5>"+table
   self.assertEqual(pune.report_heading_date(body),"2026-11-30")
   self.assertIsNone(pune.report_heading_date("<p>30 नोव्हें., 2026</p>"))
   def fetch(url):
    if "daily-bajarbhav-dates" in url:return body
    if url.endswith("2026-12-01"):return "<h5>बाजारभाव - (सोमवार, 30 नोव्हें., 2026)</h5>"+table
    raise OSError("unavailable")
   with patch.object(pune,"fetch",side_effect=fetch):
    date,rows,url=pune.find_latest_populated(feed)
   self.assertEqual(date,"2026-11-30")
   self.assertIn("daily-bajarbhav-dates",url)
   result=core.normalize({"ok":True,"data":{"records":rows,"meta":{"records":2}}},"pune",today=__import__("datetime").date(2026,12,1))
   self.assertEqual(len(result),2)
   self.assertEqual({r["price"] for r in result},{15,30})
 def test_national_directory(self):
  raw={"state":"Maharashtra","district":"Pune","market":"Test Market","commodity":"Onion","arrival_date":"01/01/2025","min_price":"100","max_price":"200","modal_price":"150"}
  with tempfile.TemporaryDirectory() as d,patch.object(national,"retrieve",return_value=[raw]):
   root=Path(d);self.assertEqual(core.native_national(root),1)
   directory=core.read(root/"national-directory.json")
   mid=directory["markets"][0]["market_id"]
   self.assertEqual(core.snapshot(root/(mid+".json"),mid)["records"][0]["price_type"],"modal")
if __name__=="__main__":unittest.main()
