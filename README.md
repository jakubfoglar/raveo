# Raveo

A warm grotesque for interfaces, text and headlines. Seven weights, three widths and an italic for every style. Designed by [Jakub Foglar](https://jakubfoglar.com) and built on [Inter](https://github.com/rsms/inter) by Rasmus Andersson.

[Try Raveo](https://raveo.jakubfoglar.com/) · [Download the family](https://github.com/jakubfoglar/raveo/releases/latest) · [Watch the film](https://raveo.jakubfoglar.com/#film)

[![Raveo in motion, from the wordmark to the curves of the lowercase a](docs/images/raveo-2.1.gif)](https://raveo.jakubfoglar.com/#film)

## The family

The little tail on the **a** and the curled leg of the **R** sit side by side in the name. You’ll find the same rounded shapes in the commas and quotation marks.

![Inter in grey and Raveo in black, comparing a, R, r, G, 1 and s](docs/images/02-letters.svg)

| Axis | Range | Settings |
| --- | --- | --- |
| Weight `wght` | 300–900 | Light 300, Regular 400, Medium 520, SemiBold 630, Bold 730, ExtraBold 850, Black 900 |
| Width `wdth` | 85–115 | Compact 85, regular width 100, Extended 115 |
| Optical size `opsz` | 14–32 | Text 14, Display 32 |

The variable fonts cover every position between these settings. The 84 static styles combine the seven weights, three widths and two optical sizes in upright and italic.

![Morning train to Kraków set at six widths from Compact to Extended](docs/images/03-width.svg)

![Seven weights shown in upright and italic](docs/images/04-weight.svg)

Raveo covers Latin-script languages across Western, Central and Northern Europe, the Baltics, Romanian and Turkish. [Try the language samples](https://raveo.jakubfoglar.com/#languages) or [browse the characters](https://raveo.jakubfoglar.com/#characters).

![A headline, running text, italics and a timetable from Prague to Vienna](docs/images/08-text.svg)

## Install

[Download the ZIP](https://github.com/jakubfoglar/raveo/releases/download/v2.1/Raveo-2.1.zip) or browse [the font files](releases/Raveo-2.1). Pick one desktop format for your apps.

- **Variable** — Install both files in [desktop/variable](releases/Raveo-2.1/desktop/variable). Select **Raveo Variable** in the font menu.
- **Static** — For apps that need individual styles, install the ones you use from [desktop/static](releases/Raveo-2.1/desktop/static). Look for **Raveo** in the font menu.

Already using Raveo? Check the [upgrade notes](docs/release-2.1.md) before replacing files in existing layouts.

## On the web

Copy the two variable WOFF2 files from [web](releases/Raveo-2.1/web) beside your stylesheet. Use `font-stretch` to set the width. The browser can choose the optical size as the text size changes.

```css
@font-face {
  font-family: "Raveo";
  src: url("Raveo-VF.woff2") format("woff2");
  font-style: normal;
  font-weight: 300 900;
  font-stretch: 85% 115%;
  font-display: swap;
}
@font-face {
  font-family: "Raveo";
  src: url("Raveo-Italic-VF.woff2") format("woff2");
  font-style: italic;
  font-weight: 300 900;
  font-stretch: 85% 115%;
  font-display: swap;
}

body { font-family: "Raveo", sans-serif; font-optical-sizing: auto; }
h1   { font-weight: 520; font-stretch: 115%; }
.tag { font-weight: 730; font-stretch: 85%; }
```

## Building Raveo

The [Glyphs sources](sources), [recipe](recipe.json) and [drawing tools](tools/lab_font.py) produce the family. Use Python 3.12. The specimen’s sharing image also uses HarfBuzz’s `hb-view`.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python tools/pipeline.py
.venv/bin/python tools/pipeline.py --italic
```

The two builds go into `build/headline/`. To regenerate the entire release, including the static fonts, ZIP and specimen data, run the following from the repository root. The release command replaces the local output for that version.

```sh
.venv/bin/python tools/release.py 2.1
.venv/bin/python tools/test_release21.py
.venv/bin/python tools/site_page.py
.venv/bin/python tools/readme_images.py
```

[**Raveo Lab**](lab/README.md) is a local editor for inspecting curves, adjusting points and proofing paragraphs. Run `.venv/bin/python tools/lab.py` and open [the Lab](http://127.0.0.1:4183/). Lab edits stay separate from the release. The earlier [workbench](workbench) uses the 2.0 drawing model.

To review spacing against 2.0, run `.venv/bin/python tools/kerning_review.py measure`, then `.venv/bin/python tools/kerning_review.py`. The report is saved in `build/kerning/2.1/report.md`.

The italic source is derived from [Inter 4.1](https://github.com/rsms/inter/tree/66647c0) with [make_italic.py](tools/make_italic.py). The [font log](FONTLOG.md) records the family’s history. Earlier files remain available in [releases](releases) and [fonts](fonts).

## Licence

Raveo is free to use, embed, modify and redistribute under the [SIL Open Font License 1.1](LICENSE.txt), including in commercial work. It may not be sold on its own. Modified fonts must keep the licence and use a different name. “Raveo” is a Reserved Font Name. Subsetting or converting the fonts without changing the letters is permitted under the name Raveo.

Designed by [Jakub Foglar](https://jakubfoglar.com). Based on Inter by Rasmus Andersson and the Inter Project Authors.
