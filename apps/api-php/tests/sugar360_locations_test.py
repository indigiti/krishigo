import sys,unittest,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parents[1]/"bin"))
import sugar360_locations as s
HEADER="mill_code,name,state,district,latitude,longitude,source_url,verified_date\n"
ROW="SM123,Test mill,Maharashtra,Pune,18.5,74.1,https://example.org/mill,2025-01-01\n"
class LocationTests(unittest.TestCase):
 def test_review_and_persist(self):
    rows=s.parse(HEADER+ROW+ROW)
    self.assertEqual(len(rows),1)
    with tempfile.TemporaryDirectory() as d:
     root=Path(d);p=s.persist(root,rows)
     self.assertFalse((root/"sugar360-locations.json").exists())
     with self.assertRaises(ValueError):s.persist(root,rows,"bad")
     self.assertEqual(s.persist(root,rows,p["sha256"])["count"],1)
 def test_invalid(self):
    for row in [ROW.replace("18.5","nan"),ROW.replace("18.5","50"),ROW.replace("https://","http://"),ROW.replace("2025-01-01","2099-01-01")]:
     with self.assertRaises(ValueError):s.parse(HEADER+row)
    with self.assertRaises(ValueError):s.parse(HEADER+ROW+ROW.replace("74.1","74.2"))
if __name__=="__main__":unittest.main()
