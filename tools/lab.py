"""Private local editor for Raveo Lab. Run with .venv/bin/python tools/lab.py."""
import argparse
import hashlib
import json
import threading
import time
import traceback
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

from lab_font import OUT, PROJECT, CUTS, compile_cut, prepare

LOCK = threading.Lock()
BUILDS = {cut: threading.Lock() for cut in CUTS}


def validate(base, edits):
    def require(ok):
        if not ok:
            raise ValueError('This edit does not match the master or exceeds its valid range.')

    def number(n, low=-4096, high=6144):
        require(type(n) is int and low <= n <= high)

    require(isinstance(edits, dict))
    for mid, edit in edits.items():
        require(mid in base['masters'] and isinstance(edit, dict) and set(edit) <= {'glyphs', 'kern'})
        for name, patch in edit.get('glyphs', {}).items():
            glyph = base['masters'][mid]['glyphs'][name]
            require(glyph['paths'] and not glyph['parts'] and set(patch) == {'advance', 'paths'})
            number(patch['advance'], 0)
            for path, ref in zip(patch['paths'], glyph['paths'], strict=True):
                for (x, y, kind), original in zip(path, ref, strict=True):
                    require(kind == original[2])
                    number(x)
                    number(y)
        for pair, delta in edit.get('kern', {}).items():
            require(len(pair) == 2 and all(c in base['chars'] for c in pair))
            number(delta, -512, 512)


def state(cut):
    path = PROJECT / f'{cut}.json'
    raw = path.read_bytes() if path.exists() else b'{}'
    return dict(revision=hashlib.sha256(raw).hexdigest(), edits=json.loads(raw))


def save(cut, body):
    with LOCK:
        old = state(cut)
        if old['revision'] != body['revision']:
            raise ValueError('Another window saved this cut. Reload before editing again.')
        validate(json.loads((OUT / cut / 'base.json').read_text()), body['edits'])
        path = PROJECT / f'{cut}.json'
        if path.exists():
            history = OUT / 'history'
            history.mkdir(exist_ok=True)
            (history / f'{cut}-{time.time_ns()}.json').write_bytes(path.read_bytes())
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(body['edits'], ensure_ascii=False, sort_keys=True, indent=1) + '\n')
        temp.replace(path)
        return state(cut)['revision']


@lru_cache(maxsize=256)
def references(cut, char, weight, width, size):
    suffix = '-Italic' if cut == 'italic' else ''
    files = {'release': PROJECT.parent / f'releases/Raveo-2.0/desktop/variable/Raveo{suffix}-VF.ttf',
             'inter': Path.home() / f'Downloads/Inter-4.1/InterVariable{suffix}.ttf'}
    result = {}
    for key, path in files.items():
        if not path.exists():
            continue
        with TTFont(path) as font:
            name = font.getBestCmap().get(ord(char))
            if not name:
                continue
            axes = {'opsz': size, 'wght': weight}
            if key == 'release':
                axes['wdth'] = width
            glyphs = font.getGlyphSet(location=axes)
            pen = SVGPathPen(glyphs, ntos=lambda n: str(round(n, 1)))
            glyphs[name].draw(pen)
            result[key] = dict(d=pen.getCommands(), advance=glyphs[name].width)
    return result


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def reply(self, body, code=200, mime='application/json'):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def route(self):
        url = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        cut = q.get('cut', 'roman')
        if cut not in CUTS:
            raise ValueError('Invalid cut')
        return url.path, cut, q

    def do_GET(self):
        try:
            path, cut, q = self.route()
            folder = OUT / cut
            if path == '/api/data':
                return self.reply((folder / 'base.json').read_bytes())
            if path == '/api/state':
                return self.reply(state(cut))
            if path == '/api/ref':
                return self.reply(references(cut, q['char'], int(q['w']), int(q['d']), int(q['o'])))
            if path == '/api/font':
                name = 'RaveoLab' + ('-Italic' if cut == 'italic' else '') + '-VF.ttf'
                return self.reply((folder / name).read_bytes(), mime='font/ttf')
            if path == '/api/release':
                name = 'Raveo' + ('-Italic' if cut == 'italic' else '') + '-VF.woff2'
                return self.reply((PROJECT.parent / 'releases/Raveo-2.0/web' / name).read_bytes(), mime='font/woff2')
            if path in ('/', '/index.html', '/lab.js', '/lab.css', '/wordmark-a.svg', '/geometry.js'):
                return super().do_GET()
            self.send_error(404)
        except (ValueError, KeyError, TypeError, OSError) as exc:
            self.reply({'error': str(exc)}, 400)

    def do_POST(self):
        host = self.headers.get('Host')
        allowed = {f'{name}:{self.server.server_port}' for name in ('127.0.0.1', 'localhost')}
        if (host not in allowed or self.headers.get('Origin') not in (None, 'http://' + host)
                or self.headers.get_content_type() != 'application/json'):
            return self.reply({'error': 'Local JSON requests only'}, 403)
        try:
            path, cut, _ = self.route()
            count = int(self.headers['Content-Length'])
            if not 0 < count <= 12_000_000:
                raise ValueError('Invalid request length')
            body = json.loads(self.rfile.read(count))
            if path == '/api/save':
                return self.reply(dict(revision=save(cut, body)))
            if path == '/api/build':
                with BUILDS[cut]:
                    current = state(cut)
                    if current['revision'] != body['revision']:
                        raise ValueError('The project changed. Reload before building.')
                    compile_cut(cut, current['edits'])
                return self.reply(dict(ok=True))
            self.send_error(404)
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            self.reply({'error': str(exc)}, 400)
        except Exception as exc:
            traceback.print_exc()
            self.reply({'error': str(exc)}, 500)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4183)
    args = parser.parse_args()
    for cut in CUTS:
        if not (OUT / cut / 'base.json').exists():
            compile_cut(cut, state(cut)['edits'], prepare(cut))
    server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(Handler, directory=str(PROJECT)))
    print(f'Raveo Lab  http://127.0.0.1:{server.server_port}/', flush=True)
    server.serve_forever()
