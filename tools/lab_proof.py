"""Typeset the local Lab proof using HarfBuzz advances, then package the latest builds."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

import uharfbuzz as hb
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'build/lab'
BLUE, INK, SOFT = '#2456e8', '#17181a', '#60636a'
S = 2


def fontfile(cut, folder=OUT):
    suffix = '-Italic' if cut == 'italic' else ''
    return folder / cut / f'RaveoLab{suffix}-VF.ttf'


def line(draw, x, y, text, size, axes, cut='roman', color=INK, folder=OUT):
    path = fontfile(cut, folder)
    face = hb.Font(hb.Face(path.read_bytes()))
    face.set_variations(dict(zip(('opsz', 'wght', 'wdth'), axes)))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    # Pillow may lack libraqm. Shape first, then draw one mapped character per glyph.
    hb.shape(face, buf, {'liga': False, 'calt': False})
    font = ImageFont.truetype(str(path), size*S)
    font.set_variation_by_axes(axes)
    with TTFont(path) as tt:
        cmap = tt.getBestCmap()
        scale = S*size/tt['head'].unitsPerEm
        pen = x*S
        for char, glyph, pos in zip(text, buf.glyph_infos, buf.glyph_positions, strict=True):
            assert tt.getGlyphID(cmap[ord(char)]) == glyph.codepoint, char
            draw.text((pen + pos.x_offset*scale, y*S-pos.y_offset*scale), char,
                      font=font, anchor='ls', fill=color)
            pen += pos.x_advance*scale
    return pen/S


def sheet(width, height):
    image = Image.new('RGB', (width*S, height*S), 'white')
    return image, ImageDraw.Draw(image)


def save(image, filename):
    image.resize((image.width//S, image.height//S), Image.Resampling.LANCZOS).save(OUT / filename)


def proof():
    image, draw = sheet(1480, 980)
    line(draw, 52, 61, 'Raveo Lab    /    2.1', 29, [14, 620, 100], color=BLUE)
    line(draw, 1180, 61, 'Roman  +  Italic', 26, [14, 450, 100], color=BLUE)
    for i, (label, cut, axes) in enumerate([
        ('Extended', 'roman', [32, 620, 115]), ('Regular', 'roman', [14, 400, 100]),
        ('Compact Black', 'roman', [32, 900, 85]), ('Compact Black Italic', 'italic', [32, 900, 85]),
        ('Extended Italic', 'italic', [32, 620, 115])
    ]):
        y = 94 + i*174
        draw.line((52*S, y*S, 1428*S, y*S), fill='#d7d9de', width=S)
        o, w, d = axes
        line(draw, 52, y+37, f'{label}    /    {w}    /    {d}    /    {o}', 20, [14, 460, 100], color=SOFT)
        end = line(draw, 48, y+136, 'Raveo  radio  Reason  Praha', 86, axes, cut)
        assert end < 1450, end
    save(image, 'Raveo-Lab-proof.png')


def comparison():
    image, draw = sheet(1240, 720)
    for j, (label, folder) in enumerate([('Previous Lab', OUT / 'before-polish'), ('Revised Lab', OUT)]):
        x = j*604 + 38
        line(draw, x, 47, label, 23, [14, 560, 100], color=BLUE if j else SOFT)
        draw.line((x*S, 72*S, (x+552)*S, 72*S), fill='#d7d9de', width=S)
        for i, cut in enumerate(('roman', 'italic')):
            line(draw, x+12+280*i, 372, 'a', 476, [32, 900, 85], cut, folder=folder)
        line(draw, x, 459, 'Raveo  Praha', 81, [32, 900, 85], 'italic', folder=folder)
        line(draw, x, 561, 'Ra  Rá  Re  Ro', 80, [32, 620, 100], folder=folder)
        line(draw, x, 636, 'Compact Black    /    900    /    85', 20, [14, 460, 100], color=SOFT)
        line(draw, x, 667, 'Display pairs    /    620    /    100', 20, [14, 460, 100], color=SOFT)
    save(image, 'Raveo-Lab-comparison.png')


if __name__ == '__main__':
    proof()
    if all(fontfile(cut, OUT / 'before-polish').exists() for cut in ('roman', 'italic')):
        comparison()
    with ZipFile(OUT / 'Raveo-Lab-draft.zip', 'w', compression=ZIP_DEFLATED) as archive:
        for cut in ('roman', 'italic'):
            for folder, ext in [('desktop', '.ttf'), ('web', '.woff2')]:
                path = fontfile(cut).with_suffix(ext)
                archive.write(path, folder + '/' + path.name)
        archive.write(ROOT / 'releases/Raveo-2.0/OFL.txt', 'OFL.txt')
        archive.write(OUT / 'Raveo-Lab-proof.png', 'Raveo-Lab-proof.png')
