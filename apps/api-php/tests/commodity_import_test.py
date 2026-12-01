import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"bin"))
import commodity_import as m

DAY="2026-01-01"
def row(**kw):
    return dict({"exchange":"mcx","commodity":"gold","symbol":"GOLD","contract_id":"123","expiry":"2026-02-01","trade_date":DAY,"currency":"INR","quote_unit":"10 g","open":"10","high":"12","low":"9","close":"11","settlement":"13","volume":"2","open_interest":"4"},**kw)
class ExchangeTests(unittest.TestCase):
    def test_registry(self):
        self.assertEqual(len(m.EX),25);self.assertTrue(all(not x["automatic"] for x in m.EX.values()))
        self.assertIn("raw-sugar",m.COM)
    def test_semantics(self):
        r=m.normalize([row(),row()],"mcx",DAY)
        self.assertEqual(len(r),1);self.assertEqual(r[0]["settlement"],13)
        self.assertEqual(r[0]["quote_unit"],"10 g")
    def test_rejections(self):
        for bad in (row(high="8"),row(expiry="2025-01-01"),row(exchange="bse"),row(commodity="unknown"),row(volume="2.5"),row(currency=""),row(close=None),row(contract_id="../x")):
            with self.subTest(bad=bad),self.assertRaises(ValueError):m.normalize([bad],"mcx",DAY)
        with self.assertRaises(ValueError):m.normalize([row(),row(close="10")],"mcx",DAY)
    def test_udiff(self):
        r={"Sgmt":"CO","Src":"MCX","FinInstrmTp":"COF","TckrSymb":"GOLD","FinInstrmId":"123","XpryDt":"2026-02-01","TradDt":DAY,"OpnPric":"10","HghPric":"12","LwPric":"9","ClsPric":"11","SttlmPric":"13"}
        meta={"123":{"symbol":"GOLD","commodity":"gold","currency":"INR","quote_unit":"10 g"}}
        self.assertEqual(m.normalize(m.udiff([r],meta,"mcx"),"mcx",DAY)[0]["close"],11)
        with self.assertRaises(ValueError):m.udiff([r],{},"mcx")
        self.assertEqual(m.udiff([dict(r,FinInstrmTp="COO")],meta,"mcx"),[])
    def test_archive_and_approval(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);rows=m.normalize([row()],"mcx",DAY)
            proof=m.provenance("https://example.com/report","license-1")
            preview=m.persist(root,"mcx",DAY,rows,proof)
            self.assertFalse(list(root.glob("*.json")))
            with self.assertRaises(ValueError):m.persist(root,"mcx",DAY,rows,proof,"bad")
            self.assertEqual(m.persist(root,"mcx",DAY,rows,proof,preview["sha256"])["status"],"imported")
            self.assertEqual(m.persist(root,"mcx",DAY,rows,proof,preview["sha256"])["status"],"unchanged")
            changed=m.normalize([row(close="10")],"mcx",DAY)
            with self.assertRaises(ValueError):m.persist(root,"mcx",DAY,changed,proof,m.persist(root,"mcx",DAY,changed,proof)["sha256"])
    def test_secret_url(self):
        with self.assertRaises(ValueError):m.provenance("https://example.com/?key=secret","license-1")
if __name__=="__main__":unittest.main()
