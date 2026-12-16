# Raveo 2.1

A refinement of the Raveo family. The lowercase **a** has a smoother bowl in Compact Black Italic. The arches in the heavier weights carry less ink at the joins. The italic **f**, **r** and **t** have individually adjusted terminals. Spacing changes include **Ra**, **Rá**, **Řá** and pairs with accents and punctuation.

[Download Raveo 2.1](https://github.com/jakubfoglar/raveo/releases/download/v2.1/Raveo-2.1.zip) · [Try your own text](https://raveo.jakubfoglar.com/#tester)

## Updating an existing layout

The width axis now runs from 85 to 115. The weight and optical size ranges stay the same. SemiBold remains at 630.

| In 2.0 | In 2.1 |
| --- | --- |
| Narrow, 60 | Compact, 85 |
| Regular width, 100 | Regular width, 100 |
| Wide, 125 | Extended, 115 |

Reassign the old Narrow and Wide styles explicitly. On the web, set the range to `font-stretch: 85% 115%` in both font faces and check any explicit `wdth` settings.

**Check line breaks before replacing fonts.** In upright Bold Display, “Morning train to Kraków” takes 40.82% more space in Compact than in the old Narrow. At regular width the difference is +0.05%. At the widest settings the line is 6.17% shorter. These measurements apply to that line at weight 730 and optical size 32. Keep [2.0](https://github.com/jakubfoglar/raveo/releases/tag/v2.0) with projects that need the original fit.

## Files

The ZIP includes two variable TrueType fonts, 84 static TrueType styles, their WOFF2 equivalents, installation notes and the SIL Open Font License. Choose the variable or static desktop files according to your app.
