import tempfile
import unittest
from pathlib import Path
from json_runtime_backup import build
class BackupTests(unittest.TestCase):
 def test_restore_and_tamper(self):
  with tempfile.TemporaryDirectory() as root:
   root=Path(root);src=root/'runtime';src.mkdir();name='workflow-farm-fields-state.json'
   content=b'{"schema":1,"next_id":1,"records":[]}'
   (src/name).write_bytes(content)
   (src/'workflow-farm-fields.initialized').write_bytes(b'1\n')
   (src/'workflow-farm-fields.lock').touch()
   backup=root/'backup';restore=root/'restore'
   self.assertEqual(build(src,backup),2)
   self.assertEqual(build(backup,restore,True),2)
   self.assertEqual((restore/name).read_bytes(),content)
   self.assertFalse((restore/'manifest.json').exists())
   self.assertEqual((restore/name).stat().st_mode&0o777,0o600)
   (backup/name).write_bytes(b'{"schema":1}')
   with self.assertRaises(ValueError):build(backup,root/'invalid',True)
   self.assertFalse((root/'invalid').exists())
   with self.assertRaises(ValueError):build(src,backup)
 def test_unknown_and_symlink_rejected(self):
  with tempfile.TemporaryDirectory() as root:
   root=Path(root);src=root/'runtime';src.mkdir()
   (src/'accounts.json').write_bytes(b'{}')
   with self.assertRaises(ValueError):build(src,root/'backup')
   (src/'accounts.json').unlink()
   (src/'workflow-farm-fields-state.json').symlink_to(root/'other')
   with self.assertRaises(ValueError):build(src,root/'backup')
if __name__=='__main__':unittest.main()
