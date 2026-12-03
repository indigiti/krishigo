import sys,unittest,tempfile
from pathlib import Path
import datetime as dt
sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
import sugar360_import as s
class Sugar360Test(unittest.TestCase):
    def test_physical_history_and_approval(self):
        text="\t".join(["Date",*s.CITIES])+"\n"+"01/01/2025\t"+"\t".join(["5000"]*9)+"\n"+"02/01/2025\t"+"\t".join(["5100"]*9)
        rows=s.parse(text,"wholesale","quintal","inclusive")
        self.assertEqual(len(rows),18)
        self.assertEqual({r["grade"] for r in rows if r["market"]=="Hyderabad"},{"S-30"})
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            preview=s.persist(root,"wholesale",rows,"test-rights")
            self.assertFalse((root/"sugar360-wholesale.json").exists())
            with self.assertRaises(ValueError):s.persist(root,"wholesale",rows,"test-rights",True,preview["sha256"])
            self.assertEqual(s.persist(root,"wholesale",rows,"test-rights",False,preview["sha256"])["count"],18)
            self.assertEqual(s.persist(root,"wholesale",rows,"test-rights")["count"],18)
        self.assertEqual(len(s.parse(text,"retail","kg","inclusive")),18)
    def test_spot_and_futures(self):
        text="\t".join(["Date",*s.SPOT]).replace("bangalore","Banglore")+"\n01/01/2025\t"+"\t".join(["5,400.50"]*8)
        self.assertEqual(len(s.parse(text,"spot","quintal","unknown")),8)
        quote="| Month | Symbol | Last | Chg | Vol |\n| Mar 27 | SBH 27 | 18.240 | 0.662 | 7796 |"
        r=s.parse(quote,"new-york","US-cent/lb","not-applicable","2026-12-03",dt.date(2026,12,4))[0]
        self.assertEqual(r["contract_month"],"2027-03")
        self.assertEqual(r["change_raw"],"0.662")
        with self.assertRaises(ValueError):s.parse(quote,"new-york","US-cent/lb","not-applicable")
        self.assertEqual(s.parse(quote,"london","USD/tonne","not-applicable","2026-12-03",dt.date(2026,12,4))[0]["unit"],"USD/tonne")
    def test_mill_duplicates_and_conflicts(self):
        header="Date\tMill Code\tMill Name\tState Zone\tLast Date Of Payment\tLifting Date\tGrade\tSeason\tRate\tRate GST\tRate With GST"
        row="01/01/2025\tSM123\tTest Mill\tGujarat\t\t\tM/30\t2025-26\t5000\t250\t5250"
        rows=s.parse(header+"\n"+row+"\n"+row,"ex-mill","quintal","inclusive")
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["mill_code"],"SM123")
        other=row.replace("01/01/2025","02/01/2025").replace("Gujarat","Maharashtra")
        rows=s.parse(header+"\n"+row+"\n"+other,"ex-mill","quintal","inclusive")
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(s.persist(Path(d),"ex-mill",rows,"test")["conflicting_mill_states"],["SM123"])
            with self.assertRaises(ValueError):s.persist(Path(d),"ex-mill",rows,"test",True)
if __name__=="__main__":unittest.main()
