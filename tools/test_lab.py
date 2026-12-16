"""Integration checks for the local Raveo Lab builds. Run after tools/lab_font.py."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen

import lab
import lab_font


def kern(path, word, w=620, d=115, o=32):
    f = hb.Font(hb.Face(path.read_bytes()))
    f.set_variations(dict(opsz=o, wght=w, wdth=d))
    def advance(enabled):
        buf = hb.Buffer()
        buf.add_str(word)
        buf.guess_segment_properties()
        hb.shape(f, buf, {'kern': enabled})
        return sum(p.x_advance for p in buf.glyph_positions)
    return advance(True) - advance(False)


class LabTest(unittest.TestCase):
    def test_baseline_spacing(self):
        for cut in lab.CUTS:
            data = json.loads((lab.OUT / cut / 'base.json').read_text())
            for mid, master in data['masters'].items():
                pairs = master['kern']
                for accented in ('Rá', 'Rä', 'Řá', 'Rå'):
                    self.assertEqual(pairs.get('Ra', 0), pairs.get(accented, 0), mid)
            self.assertEqual(data['masters']['o32-w900-wd85']['kern']['Ra'], -10)
            self.assertEqual(data['masters']['o32-w620-wd115']['kern']['Ra'], -7)

    def test_roundtrip(self):
        # Edits must not leak into another master or change the default class kerning there.
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            folder = out / 'roman'
            folder.mkdir()
            for filename in ['base.glyphs', 'base.json']:
                shutil.copyfile(lab.OUT / 'roman' / filename, folder / filename)
            with patch.object(lab, 'PROJECT', out), patch.object(lab, 'OUT', out), patch.object(lab_font, 'OUT', out):
                data = json.loads((folder / 'base.json').read_text())
                mid = 'o32-w620-wd115'
                m = data['masters'][mid]
                patch_a = m['glyphs']['a']
                patch_a.pop('parts')
                patch_a['advance'] += 15
                for idx in [18, 19, 20]:
                    patch_a['paths'][0][idx][1] += 12
                edits = {mid: {'glyphs': {'a': patch_a}, 'kern': {'ra': 9, 'Ta': -6}}}
                post = dict(revision=lab.state('roman')['revision'], edits=edits)
                self.assertRaises(ValueError, lab.save, 'roman', dict(post, edits={'bad-master': {}}))
                rev = lab.save('roman', post)
                self.assertRaises(ValueError, lab.save, 'roman', post)
                self.assertEqual(lab.state('roman')['revision'], rev)
                lab_font.compile_cut('roman', lab.state('roman')['edits'])
                path = folder / 'RaveoLab-VF.ttf'
                f = TTFont(path)
                g = f.getGlyphSet(location={'opsz': 32, 'wght': 620, 'wdth': 115})
                pen = BoundsPen(g)
                g['a'].draw(pen)
                self.assertAlmostEqual(pen.bounds[-1], 1090, delta=1)
                self.assertAlmostEqual(g['a'].width, patch_a['advance'], delta=1)
                for pair,delta in edits[mid]['kern'].items():
                    self.assertEqual(kern(path, pair), m['kern'][pair] + delta)
                    self.assertEqual(kern(path, pair, 400), data['masters']['o32-w400-wd115']['kern'][pair])
                for pair in ('Ra', 'Rá', 'Rä', 'Řá', 'Ro', 'Re', 'kx', 'T7'):
                    for o, w, d in ((32, 620, 115), (32, 900, 85), (14, 400, 100)):
                        expected = data['masters'][f'o{o}-w{w}-wd{d}']['kern'].get(pair, 0)
                        self.assertEqual(kern(path, pair, w, d, o), expected, pair)

    def test_fonts(self):
        for cut in lab.CUTS:
            folder = lab.OUT / cut
            path = next(folder.glob('*-VF.ttf'))
            f = TTFont(path)
            self.assertEqual(f['name'].getDebugName(1), 'Raveo Lab')
            self.assertAlmostEqual(f['head'].fontRevision, 2.1, places=4)
            self.assertEqual({a.axisTag: (a.minValue, a.maxValue) for a in f['fvar'].axes},
                             dict(wght=(300, 900), wdth=(85, 115), opsz=(14, 32)))
            self.assertEqual(len(f['fvar'].instances), 42)
            self.assertEqual(f.getBestCmap(), TTFont(path.with_suffix('.woff2')).getBestCmap())
            self.assertTrue(all(ord(c) in f.getBestCmap() for c in 'Raveo Praha áéřďťůĽ'))
            for o in (14, 21, 32):
                for w in (300, 360, 400, 520, 620, 730, 810, 900):
                    for d in (85, 92, 100, 105, 115):
                        g = f.getGlyphSet(location=dict(opsz=o, wght=w, wdth=d))
                        p = BoundsPen(g)
                        g['a'].draw(p)
                        self.assertGreater(p.bounds[3], 1050)
                        self.assertLess(p.bounds[3], 1170)
                        self.assertGreater(g['a'].width, 800)


if __name__ == '__main__':
    unittest.main()
