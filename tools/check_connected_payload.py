#!/usr/bin/env python3
"""Release guard: connected artifact must not contain legacy fixtures or fake seller names."""
import json
from pathlib import Path
import sys

def verify(path):
    root=Path(path)
    meta=json.loads((root/'RELEASE.json').read_text())
    assert meta['dataMode']=='connected-json' and meta['private']=='private' and meta['database']=='none'
    assert 'connected-json' in (root/'public/index.html').read_text()
    assert "define('KG_CONNECTED_RELEASE', true)" in (root/'public/api/v1/index.php').read_text()
    assert not (root/'private/api-service/fixtures/catalog.json').exists()
    assert (root/'private/api-service/fixtures/official-sources.json').is_file()
    assert (root/'private/api-service/src/Json/ResourceCatalog.php').is_file()
    assert (root/'private/api-service/src/Json/Community.php').is_file()
    assert not (root/'private/api-service/src/Production').exists()
    for item in (root/'public/assets').glob('*.js'):
        raw=item.read_text()
        for forbidden in ('Green Valley Farms','Example Fresh Retail','Mahadev Farms','Good morning, farmer','Private planning only. The operational service is not connected.'):
            assert forbidden not in raw, f'Legacy demo data in {item.name}: {forbidden}'
    print('Connected artifact boundary verified; host acceptance still required.')

if __name__=='__main__':
    verify(sys.argv[1])
