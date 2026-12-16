"""Generate Raveo Lab's editable baseline. Production recipe and release paths stay independent."""
import copy
import json
from itertools import product
import re
import unicodedata

import numpy as np
from glyphsLib import load

import pipeline as P
from curves import square_arcs
from spacing import profile, pair_shortfall

PROJECT = P.ROOT / 'lab'
OUT = P.BUILD / 'lab'
CUTS = ('roman', 'italic')
CHARS = ' ' + P.GUARD_CHARS
DRAWINGS = json.loads((PROJECT / 'a.json').read_text())


# Additional spacing in font units at each master. These are isolated collisions
# with symbols outside the text proof, measured on the compiled outlines.
SYMBOL_FIT = json.loads((PROJECT / 'symbol-spacing.json').read_text())
POSITIONS = list(product(CUTS, (14, 32), (300, 400, 620, 900), (85, 100, 115)))
assert all(len(row) == len(POSITIONS) for row in SYMBOL_FIT.values())


def recipe():
    return P.load_recipe(P.ROOT / 'recipe.json',
                         json.loads((PROJECT / 'recipe.json').read_text()))


def balance_a(points):
    """Match curvature across the horizontal and vertical extrema before leaning."""
    original = points.copy()
    for path, joins in ((points[:41], (2, 9, 12, 19, 33, 40)), (points[41:], (7, 10))):
        # At a cubic endpoint curvature is proportional to the perpendicular
        # distance of the far handle divided by the near handle length squared.
        # Share the change across the two sides. Adjacent extrema share handles.
        for _ in range(6):
            for i in joins:
                prev, point, nxt = path[i-1], path[i], path[(i+1) % len(path)]
                axis = 0 if prev[1] == point[1] else 1
                a = abs(path[i-2, 1-axis] - point[1-axis])
                b = abs(path[(i+2) % len(path), 1-axis] - point[1-axis])
                left, right = prev[axis] - point[axis], nxt[axis] - point[axis]
                if min(a, b) > 0 and left * right < 0:
                    ratio = (a * right**2 / (b * left**2))**.25
                    prev[axis] = point[axis] + left * ratio
                    nxt[axis] = point[axis] + right / ratio
    # Retain the drawn tension, especially at the short return of the foot.
    points[:] = original + np.clip((points - original) * .85, -14, 14)


def letter_a(data, x, y, loc):
    """Use the same cubic skeleton in all masters. Keep the source's anchors and advance."""
    path = DRAWINGS[f"{loc['opsz']}/{loc['width']}/{loc['weight']}"]
    coords = np.array([float(v) for v in re.findall(r'-?\d+', path)]).reshape(-1, 2)
    if len(coords) != 54 or re.findall('[A-Z]', path) != list('MCCLCCCLCCLCCLCCLCZMCLLCCZ'):
        raise ValueError(f'Unexpected a topology at {loc}')
    # Closed Glyphs paths end on their starting point. The initial M duplicates that point.
    coords = np.delete(coords, [0, 42], axis=0)
    working = copy.copy(data)
    working.shapes, working.paths = [], []
    offset = 0
    for commands, corners in [('CCLCCCLCCLCCLCCLC', {5, 6, 11, 12, 14, 15}), ('CLLCC', {1})]:
        nodes = []
        for i, op in enumerate(commands):
            if op == 'C':
                nodes.extend([('offcurve', False), ('offcurve', False)])
            nodes.append(('curve' if op == 'C' else 'line', i not in corners))
        working.shapes.append(('path', True, nodes))
        working.paths.append((offset, len(nodes), [n[0] for n in nodes], [n[1] for n in nodes]))
        offset += len(nodes)
    assert offset == len(coords)
    working.n_nodes = offset
    working.node_idx = np.arange(offset)
    anchors = x[data.n_nodes:], y[data.n_nodes:]
    if loc['slant'][0]:
        # Move extrema with both handles. Independent stem-based corrections
        # oversteer the small inside curves, particularly in Compact Black.
        x, y = coords[:, 0], coords[:, 1]
        compact = max(0, (100 - loc['width']) / 15)
        dark = max(0, (loc['weight'] - 400) / 500)
        x[18:21] -= 18 + 5 * compact
        x[11:14] -= 6 + 4 * (1-dark)
        x[[39, 40, 0]] += 16 + 4 * compact
        x[[50, 51, 41]] += 8 + 4 * (1-dark)
        x[14:18] -= 4 + 6 * dark
        y[14:18] += 4 + 7 * compact * dark
        x[25:32] -= 4 + 7 * compact
    balance_a(coords)
    x = np.concatenate((coords[:, 0], anchors[0]))
    y = np.concatenate((coords[:, 1], anchors[1]))
    return working, x, y


class LabPipeline(P.Pipeline):
    def derive(self, recipe, out_path):
        report = super().derive(recipe, out_path)
        finish_drawings(self, recipe, out_path)
        return report

    def _keep_correction(self, source, data, name, loc, x, y, keep, more=1.0):
        if loc['width'] < 100:
            super()._keep_correction(source, data, name, loc, x, y, keep, more)

    def shape(self, plan, name, loc):
        data, x, y, adv = super().shape(plan, name, loc)
        if not plan['recipe'].get('kerning_floor'):  # unmodified reference in the spacing guard
            return data, x, y, adv
        if name == 'a':
            data, x, y = letter_a(data, x, y, loc)
        dark = max(0, (loc['weight'] - 400) / 500)
        compact = loc['width'] == 85
        # Relieve the shoulders together. Preserve the vertical sides and
        # use the same tangent at the apex of each inside arch.
        lift = dark * (10 if compact else 7)
        if name in ('h', 'n') and data.n_nodes == 21:
            y[:4] += np.array([1.7, 1, 1, 1]) * lift
        if name == 'm' and data.n_nodes == 37:
            for i in [2, 11]:
                y[i:i+4] += np.array([1.7, 1, 1, 1]) * lift
        if name == 'u' and data.n_nodes == 21:
            y[9:13] -= np.array([1.7, 1, 1, 1]) * lift
        if name == 'e' and data.n_nodes == 31:
            y[17:19] -= dark * 6
            # Open up the lower aperture, carrying the two adjacent handles.
            y[1:5] += (4 + 8*dark) * np.array([.55, 1, 1, .55])
        if compact:
            # Modest shoulder tension only in the compact round family. Keep symbols untouched.
            if name in ('o', 'O', 'zero', 'b', 'p', 'c', 'C', 'e', 'g'):
                square_arcs(data, x, y, .115 + .07 * dark)
            if name == 'e' and data.n_nodes == 31:
                y[17:19] -= 4 + 9 * dark
            if name in ('n', 'h') and data.n_nodes == 21:
                y[:4] += np.array([13, 6, 6, 6]) * (.45 + dark)
                y[-1] += 9 * dark
        return data, x, y, adv


def pair_value(font, mid, l, r):
    table = font.kerning[mid]
    for left in (l.name, '@MMK_L_' + (l.rightKerningGroup or '')):
        row = table.get(left, {})
        for right in (r.name, '@MMK_R_' + (r.leftKerningGroup or '')):
            if right in row:
                return round(row[right])
    return 0


def set_pair(font, mid, left, right, delta):
    row = font.kerning[mid].setdefault(left.name, {})
    row[right.name] = pair_value(font, mid, left, right) + delta


def refine_joins(glyphs, master, cut):
    o, w, d = master.axes
    y = glyphs['y'].layers[master.id].paths[0].nodes
    assert len(y) == 25 and y[19].smooth and y[22].smooth
    if w == 900:
        # Keep the short straight section of the descender in line with its
        # handle. A consistent split across widths also protects intermediates.
        a, b, c = y[18:21]
        shift = (8 if d == 115 else 19) if o == 14 else (10 if d == 85 else 0)
        c.position = (c.position.x - shift, c.position.y)
        t = .36 if o == 14 else .44
        b.position = tuple(round(u + t * (v-u)) for u, v in zip(a.position, c.position))
    if (o, w) == (14, 300):
        a, b, c = (n.position for n in y[21:24])
        y[23].position = (c.x, round(b.y + (b.y-a.y)*(c.x-b.x)/(b.x-a.x)))
    # Grid rounding at the ends of short handles on the italic hook and foot.
    if cut == 'italic':
        if (o, w, d) == (14, 300, 100):
            handle = glyphs['_part.t_base'].layers[master.id].paths[0].nodes[9]
            handle.position = (handle.position.x, handle.position.y+1)
        if (o, w, d) in ((14, 400, 115), (32, 400, 85)):
            handle = glyphs['J'].layers[master.id].paths[0].nodes[10]
            handle.position = (handle.position.x + (2 if d == 85 else -2), handle.position.y)


def fit_tight_pairs(font, glyphs, chars, mid):
    # Check corners and diagonals in the final, leaned outlines. The f/t
    # crossbars are designed to connect and do not belong in this list.
    cache = {}
    def outer(glyph):
        if glyph.name not in cache:
            layer = glyph.layers[mid]
            assert not layer.components
            cache[glyph.name] = profile([[(n.position.x, n.position.y, n.type)
                                          for n in path.nodes] for path in layer.paths])
        return cache[glyph.name]

    for pair in ('T7', 'kA', 'kx', 'kX', 'KX', 'XX', 'AX', 'KA', 'XA', 'xA', 'Ax', 'VW', 'WV'):
        left, right = (glyphs[chars[c]] for c in pair)
        extra = pair_shortfall(outer(left), left.layers[mid].width, outer(right),
                               pair_value(font, mid, left, right), 44 if pair == 'T7' else 38)
        set_pair(font, mid, left, right, round(extra))


def pack_layer(layer):
    paths = [[[round(n.position.x), round(n.position.y),
               0 if n.type == 'offcurve' else 2 if n.smooth else 1]
              for n in path.nodes] for path in layer.paths]
    parts = [[c.name, *[round(t, 6) for t in c.transform]] for c in layer.components]
    return dict(advance=round(layer.width), paths=paths, parts=parts)


def pack(font, chars):
    """Snapshot the cubic outlines and resolved Latin pairs for instant browser proofing."""
    glyphs = {g.name: g for g in font.glyphs}
    mapped = {c: glyphs[n] for c, n in chars.items()}
    result = {}
    for master in font.masters:
        mid = master.id
        layers = {}
        def add(name):
            if name not in layers:
                layers[name] = pack_layer(glyphs[name].layers[mid])
                for child, *_ in layers[name]['parts']:
                    add(child)
        for g in mapped.values():
            add(g.name)
        pairs = {l+r: k for l, left in mapped.items() for r, right in mapped.items()
                 if (k := pair_value(font, mid, left, right))}
        result[mid] = dict(glyphs=layers, kern=pairs)
    return dict(chars=chars, masters=result)


def prepare(cut):
    folder = OUT / cut
    folder.mkdir(parents=True, exist_ok=True)
    r = recipe()
    p = LabPipeline(italic=cut == 'italic')
    path = folder / 'base.glyphs'
    p.derive(r, path)
    chars = {c: p.cmap[ord(c)] for c in CHARS if ord(c) in p.cmap}
    print(cut, 'master drawings ready', flush=True)
    payload = pack(p.font, chars)
    (folder / 'base.json').write_text(json.dumps(payload, separators=(',', ':')))
    return p.font


def finish_drawings(p, r, path):
    cut = 'italic' if p.italic else 'roman'
    font = p.font
    font.versionMajor, font.versionMinor = map(int, f"{float(r['version']):.3f}".split('.'))
    # The new intermediate master is between knots of the inherited Inter weight mapping.
    mapping = font.customParameters['Axis Mappings']['wght']
    mapping['620'] = 620
    chars = {c: p.cmap[ord(c)] for c in CHARS if ord(c) in p.cmap}
    families = {c: set() for c in 'Rraeco'}
    glyphs = {g.name: g for g in font.glyphs}
    for u, name in p.cmap.items():
        root = unicodedata.normalize('NFD', chr(u))[0]
        if root in families and name in glyphs:
            families[root].add(name)
    for m in font.masters:
        o, w, d = m.axes
        # Give the italic a freer exit on t and a more projecting f hook.
        # Move the terminals with their controls after leaning, keeping stems fixed.
        if cut == 'italic':
            for part, indices, dx, dy in (
                    ('_part.f_base', range(6, 10), 11 if d == 85 else 16, -12),
                    ('_part.t_base', range(5, 9), 12, 12 if w < 900 else 7),
                    ('r', range(6, 10), -5 if d == 85 else 0, -9)):
                nodes = glyphs[part].layers[m.id].paths[0].nodes
                for i in indices:
                    pos = nodes[i].position
                    nodes[i].position = (pos.x + dx, pos.y + dy)
        refine_joins(glyphs, m, cut)
        fit_tight_pairs(font, glyphs, chars, m.id)
        index = POSITIONS.index((cut, o, w, d))
        # Contextual alternates raise brackets and dashes next to capitals.
        # The base punctuation already has its own clearance pass.
        def symbol(char):
            name = p.cmap[ord(char)]
            return glyphs[name + '.case' if char in '[]–—' else name]
        for (left, right), adjustments in SYMBOL_FIT.items():
            set_pair(font, m.id, symbol(left), symbol(right), adjustments[index])
        if cut == 'italic' and (o, w) == (14, 400) and d in (85, 100):
            # The automatic cut put the first join near the tip only in these two masters.
            # Match the shoulder and handle proportions to the adjacent Light and SemiBold.
            nodes = font.glyphs['s'].layers[m.id].paths[0].nodes
            shoulder = {
                85: [(718, 851), (866, 897), (860, 940), (844, 978), (824, 1009), (776, 1084), (687, 1132)],
                100: [(839, 848), (998, 897), (991, 943), (971, 978), (946, 1009), (886, 1084), (789, 1132)],
            }
            assert len(nodes) == 46 and nodes[19].smooth
            for i, point in enumerate(shoulder[d], start=15):
                nodes[i].position = point
        # The leg ends close to the left flank of a. Keep a smaller
        # adjustment against rounds. Carry the fit to precomposed accents.
        heavy = w == 900
        opening = {85: 13, 100: 16, 115: 19}[d] + (3 if heavy else 0)
        arm = ({85: 5, 100: 8, 115: 11}[d] if not heavy else 5) if o == 32 else (10 if heavy else 3)
        if cut == 'italic':
            arm += 4 if heavy else 2
        for pair, delta in [('Ra', opening), ('Re', 5), ('Ro', 5), ('Rc', 5), ('ra', arm)]:
            for left in sorted(families[pair[0]]):
                for right in sorted(families[pair[1]]):
                    set_pair(font, m.id, glyphs[left], glyphs[right], delta)
    font.save(str(path))


def apply_edits(font, payload, edits):
    """Apply final leaned coordinates, preserving anchors, components and point order."""
    glyphs = {g.name: g for g in font.glyphs}
    affected_pairs = {pair for m in edits.values() for pair in m.get('kern', {})}
    for mid in payload['masters']:
        change = edits.get(mid, {})
        for name, patch in change.get('glyphs', {}).items():
            layer = glyphs[name].layers[mid]
            for path, nodes in zip(layer.paths, patch['paths'], strict=True):
                for node, (x, y, _) in zip(path.nodes, nodes, strict=True):
                    node.position = (x, y)
            layer.width = patch['advance']
        # Make an exception at every master so a zero override interpolates to the class value.
        for pair in affected_pairs:
            left, right = (glyphs[payload['chars'][c]] for c in pair)
            set_pair(font, mid, left, right, change.get('kern', {}).get(pair, 0))


def compile_cut(cut, edits, font=None):
    folder = OUT / cut
    if font is None:
        with (folder / 'base.glyphs').open() as source:
            font = load(source)
    payload = json.loads((folder / 'base.json').read_text())
    apply_edits(font, payload, edits)
    path = folder / 'edited.glyphs'
    font.save(str(path))
    report = P.compile_font(recipe(), path, folder, True, cut == 'italic', font.masters[0].italicAngle or 0)
    print(cut, report['ttf'], report['glyphs'], 'glyphs', flush=True)


if __name__ == '__main__':
    import sys
    for cut in sys.argv[1:] or CUTS:
        assert cut in CUTS
        edits = PROJECT / f'{cut}.json'
        compile_cut(cut, json.loads(edits.read_text()) if edits.exists() else {}, prepare(cut))
