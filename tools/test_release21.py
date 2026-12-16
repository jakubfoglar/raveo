"""Check released bytes, variable coordinates, style names and shaped text without installing fonts."""
from itertools import product
from pathlib import Path
import json
import zipfile
import uharfbuzz as hb
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'releases/Raveo-2.1'
OLD = OUT.with_name('Raveo-2.0')
AXES = {'opsz': (14, 14, 32), 'wdth': (85, 100, 115), 'wght': (300, 400, 900)}
SAMPLE = 'Morning train to Kraków'


def advance(face, text, location, kern=True):
    font = hb.Font(face)
    font.set_variations(location)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {'kern': kern})
    assert all(g.codepoint for g in buf.glyph_infos), text
    return sum(pos.x_advance for pos in buf.glyph_positions)


def verify():
    archive = OUT.with_name(OUT.name + '.zip')
    files = [p for p in OUT.rglob('*') if p.is_file() and p.name not in ('recipe.json', '.DS_Store')]
    assert len(files) == 174
    if archive.exists():
        with zipfile.ZipFile(archive) as z:
            assert len(z.namelist()) == len(files)
            for path in files:
                assert z.read(path.relative_to(OUT.parent).as_posix()) == path.read_bytes(), path
        print('174 archived files match disk')
    else:
        print('No downloaded ZIP present. Testing the unpacked release.')
    reference = TTFont(OLD / 'desktop/variable/Raveo-VF.ttf')
    points = set(reference.getBestCmap())
    seen = set()
    for italic, cut, stem in [(False, 'roman', 'Raveo-VF'), (True, 'italic', 'Raveo-Italic-VF')]:
        vf = OUT / 'desktop/variable' / (stem + '.ttf')
        font = TTFont(vf)
        face = hb.Face(vf.read_bytes())
        baseline = ROOT / 'build/lab' / cut / 'base.json'
        proof = json.loads(baseline.read_text())['masters'] if baseline.exists() else {}
        for o, w, d in product((14, 32), (300, 400, 620, 900), (85, 100, 115)):
            axes = dict(opsz=o, wght=w, wdth=d)
            def pair(text):
                return advance(face, text, axes) - advance(face, text, axes, False)
            for word in ('Ra', 'Rá', 'Rä', 'Řá', 'Rå', 'Re', 'Ro', 'Rc', 'ra', 'Ta', 'kx', 'T7'):
                if word.endswith(('á', 'ä', 'å')):
                    assert pair(word) == pair('Ra'), (cut, axes, word)
                if proof:
                    expected = proof[f'o{o}-w{w}-wd{d}']['kern'].get(word, 0)
                    assert abs(pair(word) - expected) <= 1, (cut, axes, word, pair(word), expected)
        # Contextual alternates substitute capital-height punctuation before kerning.
        axes = dict(opsz=32, wght=900, wdth=115)
        for word in ('Î[', 'Ï[', ']Î', ']Ï', 'ť}', 'ľ°', '{j'):
            assert pair(word) > 0, (cut, word, pair(word))
        for word in ('–Ł', '—Ł'):
            # The italic dash already clears Ł at this location.
            assert pair(word) == (0 if italic else 56), (cut, word, pair(word))
        instances = font['fvar'].instances
        assert len(instances) == 42
        assert {(i.coordinates['opsz'], i.coordinates['wght'], i.coordinates['wdth']) for i in instances} == set(
            product((14, 32), (300, 400, 520, 630, 730, 850, 900), (85, 100, 115)))
        for inst in [None, *instances]:
            name = 'Raveo-' + font['name'].getDebugName(inst.subfamilyNameID).replace(' ', '') if inst else stem
            desktop = OUT / 'desktop/static' / (name + '.ttf') if inst else vf
            web = OUT / ('web/static' if inst else 'web') / (name + '.woff2')
            ttf, woff = TTFont(desktop), TTFont(web)
            assert ttf['hmtx'].metrics == woff['hmtx'].metrics, name
            for table in ('GPOS', 'GSUB'):
                assert ttf.getTableData(table) == woff.getTableData(table), (name, table)
            assert ttf['name'].getDebugName(6) == woff['name'].getDebugName(6)
            ps = ttf['name'].getDebugName(6)
            assert ps and ps not in seen, ps
            seen.add(ps)
            for f in (ttf, woff):
                assert set(f.getBestCmap()) == points and len(f.getGlyphOrder()) == 1064, name
                assert all(getattr(f['hhea'], key) == getattr(reference['hhea'], key)
                           for key in ('ascent', 'descent', 'lineGap'))
                assert abs(f['head'].fontRevision - 2.1) < .0001 and '2.100' in f['name'].getDebugName(5)
                assert bool(f['head'].macStyle & 2) == bool(f['OS/2'].fsSelection & 1) == italic, name
                if inst:
                    assert 'fvar' not in f
                else:
                    assert {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in f['fvar'].axes} == AXES
            if inst:
                static = hb.Face(desktop.read_bytes())
                for text in (SAMPLE, 'Ráno v Praze', 'Ra Řá ro ra Re', '07:42', 'Ï[', '–Ł', 'ť}'):
                    diff = advance(static, text, {}) - advance(face, text, inst.coordinates)
                    assert abs(diff) <= len(text), (name, text, diff)
        print(cut, '42 named instances and 24 master positions checked', 'against Lab' if proof else '')
    assert len(seen) == 86
    old, new = [hb.Face((p / 'desktop/variable/Raveo-VF.ttf').read_bytes()) for p in (OLD, OUT)]
    for a, b in ((60, 85), (100, 100), (125, 115)):
        x, y = [advance(f, SAMPLE, dict(wght=730, opsz=32, wdth=d)) for f, d in ((old, a), (new, b))]
        print(f'{a} → {b}: {x} → {y} ({(y/x-1):+.2%})')


if __name__ == '__main__':
    verify()
