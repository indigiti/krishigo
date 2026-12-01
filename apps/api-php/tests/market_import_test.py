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
    def test_chinimandi_html_formats(self):
        from native_market import sugar
        today=dt.date(2026,12,1)
        def table(headers,rows):
            return "<table><tr>"+"".join("<th>"+x+"</th>" for x in headers)+"</tr>"+"".join("<tr>"+"".join("<td>"+x+"</td>" for x in r)+"</tr>" for r in rows)+"</table>"
        wholesale=table(["Date",*sugar.CITIES],[["01/12/2026",*["5000"]*9]])
        out=m.normalize(sugar.parse(wholesale,"sugar-wholesale","quintal",today),"sugar-wholesale",today=today)
        self.assertEqual(len(out),9)
        self.assertEqual(next(r for r in out if r["market_id"]=="hyderabad")["grade"],"S-30")
        h=["Date","Mill Code","Mill Name","Mill Shortname","State Zone","Last Date Of Payment","Lifting Date","Grade","Season","Rate","Rate GST","Rate With GST"]
        r=["28-11-2026","123","Test mill","TM","Maharashtra","30-11-2026","30-11-2026","M/30","2026-27","5000","250","5250"]
        for headers,values in [(h,r),([h[0],"Tender number",*h[1:]],[r[0],"T-1",*r[1:]])]:
            out=m.normalize(sugar.parse(table(headers,[values]),"sugar-tenders","quintal",today),"sugar-tenders",today=today)
            self.assertEqual(out[0]["mill_code"],"123")
            self.assertEqual(out[0]["rate_ex_gst"],5000)
            self.assertEqual(out[0]["gst_amount"],250)
            self.assertEqual(out[0]["price"],5250)
            self.assertEqual(out[0]["tender_number"],"T-1" if len(headers)==13 else None)
        with self.assertRaises(ValueError):sugar.parse(table(h,[r[:-1]+["5000"]]),"sugar-tenders","quintal",today)
        with self.assertRaises(ValueError):sugar.parse(table(h,[]),"sugar-tenders","quintal",today)
        with patch.dict(m.os.environ,{"KRISHIGO_SUGAR_AUTOMATIC":"enabled","KRISHIGO_SUGAR_RIGHTS_REFERENCE":"CI-only permission","KRISHIGO_SUGAR_WHOLESALE_FORMAT":"html","KRISHIGO_SUGAR_WHOLESALE_UNIT":"quintal"}):
            self.assertEqual(m.sugar_url("sugar-wholesale"),sugar.URLS["sugar-wholesale"])
            with patch.dict(m.os.environ,{"KRISHIGO_SUGAR_WHOLESALE_UNIT":""}):
                with self.assertRaises(ValueError):m.sugar_url("sugar-wholesale")
    def test_secondary_tender_requires_rights_and_preserves_primary(self):
        import json
        first=row(market_id="mill-123",market_name="CI Mill",name_en="Sugar",date="2026-01-01",grade="M-30",tax_basis="inclusive",price_type="quoted",tender_id="ci-tender",unit="quintal")
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);source=root/"tenders.json";source.write_text(json.dumps(envelope(first)))
            preview=m.run(root,"sugar-tenders",file=source)
            m.run(root,"sugar-tenders",file=source,approve=preview["sha256"])
            with patch.dict(m.os.environ,{"KRISHIGO_TENDER_EBUYSUGAR_RIGHTS_REFERENCE":""}):
                with self.assertRaises(ValueError):m.run(root,"sugar-tenders",file=source,provider="ebuysugar")
            with patch.dict(m.os.environ,{"KRISHIGO_TENDER_EBUYSUGAR_RIGHTS_REFERENCE":"CI-only approval"}):
                preview=m.run(root,"sugar-tenders",file=source,provider="ebuysugar")
                m.run(root,"sugar-tenders",file=source,provider="ebuysugar",approve=preview["sha256"])
                rows=m.snapshot(root/"sugar-tenders.json","sugar-tenders")["records"]
                self.assertEqual({r["source"] for r in rows},{"ChiniMandi tenders","eBuySugar tenders"})
                self.assertEqual(len({r["feed"] for r in rows}),2)
            newer=m.normalize(envelope(dict(first,date="2026-01-02")),"sugar-tenders")
            with patch.object(m,"fetch",return_value=envelope(dict(first,date="2026-01-02"))):
                m.run(root,"sugar-tenders")
            rows=m.snapshot(root/"sugar-tenders.json","sugar-tenders")["records"]
            self.assertEqual(len(rows),2)
            self.assertEqual(next(r for r in rows if r["source"]=="eBuySugar tenders")["report_date"],"2026-01-01")
            self.assertEqual(next(r for r in rows if r["source"]=="ChiniMandi tenders")["report_date"],newer[0]["report_date"])
    def test_market_doctor_repairs_only_owned_private_storage(self):
        import market_doctor
        with tempfile.TemporaryDirectory() as d:
            base=Path(d).resolve();root=base/"private";public=base/"public"
            root.mkdir();public.mkdir();store=root/"market-state";store.mkdir(mode=0o755)
            with patch.dict(m.os.environ,{"KRISHIGO_MARKET_DATA_DIR":""}):
                self.assertFalse(market_doctor.check(root,public)["storage_private"])
                self.assertTrue(market_doctor.check(root,public,repair=True)["storage_private"])
                self.assertEqual(store.stat().st_mode&0o777,0o700)
            other=base/"other";other.mkdir()
            with patch.dict(m.os.environ,{"KRISHIGO_MARKET_DATA_DIR":str(other)}):
                with self.assertRaises(ValueError):market_doctor.check(root,public,repair=True)
    def test_fixed_sources(self):
        with self.assertRaises(ValueError):m.partition("national","../../x")
        with self.assertRaises(ValueError):m.fetch("sugar-wholesale")
if __name__=="__main__":unittest.main()
