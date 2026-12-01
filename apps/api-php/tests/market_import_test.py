import datetime as dt
import importlib.util
import tempfile
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
spec=importlib.util.spec_from_file_location("market_import",Path(__file__).parents[1]/"bin"/"market_import.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def row(**kwargs):
    return dict({"market_id":"main-market-yard","feed_slug":"main-fruit","market_name":"Main Market Yard","name_en":"Mango","unit":"kg","date":"2026-01-01","min":10,"max":20,"average":15},**kwargs)
def envelope(*rows):
    return {"ok":True,"data":{"records":list(rows),"meta":{"records":len(rows)},"count":len(rows)}}

class ImportTests(unittest.TestCase):
    def norm(self,*rows):
        return m.normalize(envelope(*rows),"pune",today=dt.date(2026,1,3))
    def test_dedup_units(self):
        r=self.norm(row(),row())
        self.assertEqual(len(r),1);self.assertEqual(r[0]["unit"],"kg")
        self.assertEqual(r[0]["price_type"],"average");self.assertIsNone(r[0]["arrival"])
    def test_invalid(self):
        for bad in (row(min=21),row(average=float("nan")),row(date="2027-01-01"),row(market_id="../bad"),row(unit="")):
            with self.subTest(bad=bad),self.assertRaises(ValueError):self.norm(bad)
        with self.assertRaises(ValueError):self.norm(row(),row(average=16))
        with self.assertRaises(ValueError):self.norm()
    def test_national(self):
        market="agmarknet-test"
        r=row(market_id=market,unit="quintal",price_type="modal")
        result=m.normalize(envelope(r),"national",market,dt.date(2026,1,3))
        self.assertEqual(result[0]["price_type"],"modal")
        with self.assertRaises(ValueError):m.normalize(envelope(row()),"national",market,dt.date(2026,1,3))
    def test_last_good_and_archive(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);rows=self.norm(row(date="2026-01-02"))
            self.assertEqual(m.publish(root,"pune",rows,m.stamp()),"imported")
            original=(root/"pune.json").read_bytes()
            self.assertEqual(m.publish(root,"pune",rows,m.stamp()),"unchanged")
            with self.assertRaises(ValueError):m.publish(root,"pune",self.norm(row()),m.stamp())
            self.assertEqual(original,(root/"pune.json").read_bytes())
            self.assertEqual(len(list((root/"history").glob("*.json"))),1)
    def test_failure_backoff(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            with patch.object(m,"native_pune",return_value=self.norm(row())):
                self.assertEqual(m.run(root,"pune")["status"],"imported")
            before=(root/"pune.json").read_bytes()
            with patch.object(m,"native_pune",side_effect=OSError):
                with self.assertRaises(OSError):m.run(root,"pune")
                self.assertEqual(m.run(root,"pune",scheduled=True)["status"],"not_due")
            self.assertEqual(before,(root/"pune.json").read_bytes())
    def test_manual_approval(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);f=root/"rates.csv"
            f.write_text("market_id,market_name,name_en,unit,date,min,max,average,grade,tax_basis,price_type\nmumbai,Mumbai,Sugar,quintal,2026-01-01,3500,3500,3500,M-30,inclusive,quoted\n")
            preview=m.run(root,"sugar-wholesale",file=f)
            self.assertEqual(preview["status"],"preview")
            self.assertFalse((root/"sugar-wholesale.json").exists())
            with self.assertRaises(ValueError):m.run(root,"sugar-wholesale",file=f,approve="bad")
            self.assertEqual(m.run(root,"sugar-wholesale",file=f,approve=preview["sha256"])["status"],"imported")
    def test_fixed_sources(self):
        with self.assertRaises(ValueError):m.partition("national","../../x")
        with self.assertRaises(ValueError):m.fetch("sugar-wholesale")
if __name__=="__main__":unittest.main()
