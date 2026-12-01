import datetime as dt,json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"bin"))
from resource_import import normalize,publish
class ResourceImportTest(unittest.TestCase):
 def test_rights_source_and_last_good(self):
  registry={"sources":[{"id":"test","url":"https://example.org/","modules":[7]}]}
  row={"title":"CI resource","summary":"CI test only","url":"https://example.org/resource","source_date":"2025-01-01","modules":[7]}
  doc={"schema":1,"source_id":"test","rights_reference":"CI permission","reviewed_by":"CI reviewer","public_redistribution_authorized":True,"records":[row]}
  with self.assertRaises(ValueError):normalize(dict(doc,public_redistribution_authorized=False),registry)
  with self.assertRaises(ValueError):normalize(dict(doc,records=[dict(row,url="https://evil.example/")]),registry)
  with self.assertRaises(ValueError):normalize(dict(doc,records=[dict(row,modules=[3])]),registry)
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);first=normalize(doc,registry)
   self.assertEqual(publish(root,first),"imported");self.assertEqual(publish(root,first),"unchanged")
   before=(root/"resource-test.json").read_bytes()
   with self.assertRaises(ValueError):publish(root,normalize(dict(doc,records=[dict(row,source_date="2024-01-01")]),registry))
   self.assertEqual((root/"resource-test.json").read_bytes(),before)
if __name__=="__main__":unittest.main()
