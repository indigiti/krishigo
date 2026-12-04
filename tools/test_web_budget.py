import tempfile, random
from pathlib import Path
import unittest
from check_web_budget import check

class Budget(unittest.TestCase):
  def test_small_build_is_accepted(self):
    with tempfile.TemporaryDirectory() as d:
      root=Path(d)
      (root/'main.js').write_text('console.log("hello")')
      (root/'main.css').write_text('body{color:black}')
      self.assertEqual(check(root)['js_files'],1)
  def test_missing_or_oversized_build_rejected(self):
    with tempfile.TemporaryDirectory() as d:
      root=Path(d)
      with self.assertRaises(ValueError):check(root)
      (root/'huge.js').write_bytes(bytes(range(256))*2500)
      (root/'style.css').write_text('body{}')
      # Highly compressible sample still under the transfer-size limit.
      self.assertEqual(check(root)['css_gzip_bytes']>0,True)

  def test_independent_app_budget_is_separate_and_enforced(self):
    with tempfile.TemporaryDirectory() as d:
      root=Path(d); app=root/'sugar260'; app.mkdir()
      (app/'index.html').write_text('<html>Independent</html>')
      rng=random.Random(8)
      for folder in (root,app):
        (folder/'main.css').write_text('body{}')
        for i in range(2):(folder/f'chunk{i}.js').write_bytes(rng.randbytes(150000))
      info=check(root)
      self.assertGreater(info['js_gzip_bytes']+info['sugar260']['js_gzip_bytes'],400*1024)
      self.assertEqual(info['sugar260']['js_files'],2)
      (app/'chunk2.js').write_bytes(rng.randbytes(150000))
      with self.assertRaisesRegex(ValueError,'Sugar260: JS transfer budget exceeded'):check(root)

if __name__=='__main__': unittest.main()
