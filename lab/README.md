# Raveo Lab

A local editor for Raveo 2.1. It shares the release drawings and root recipe, with separate family and version settings in `lab/recipe.json`. Edits stay in `lab/` and `build/lab/`. The release builder ignores saved Lab edits until the corresponding changes are made in the source drawings or generator.

## Start

From the repository root, use the Python environment with the repository requirements installed.

```sh
.venv/bin/python tools/lab.py
```

Open [the local editor](http://127.0.0.1:4183/). The first launch prepares any missing baselines. Use `--port 4184` if needed.

## Proof and edit

- Open [Text samples](http://127.0.0.1:4183/#samples) for an editable English or Czech article, headings, a pull quote in the actual italic and a pair line. Switch between the latest compiled Lab fonts and 2.0, toggle kerning, or invert the page. Copy edits last until reload. Reset text restores the selected language.
- The heading and pair line use the editor axes. Width and cut carry through the article, with the pull quote always italic. Body text starts at weight 400 and optical size 14. Use **Match body to heading axes** to stress-test the entire page with the current settings. The size and leading sliders control the typesetting independently of the font axes.
- Start at the signature Display 620 / 115. **Compare 2.0** uses the actual compiled fonts at matching settings. The other three proof locations are Text 400 / 100 and Display 900 / 85, upright and italic. Each row opens its master.
- Select an exact master in the grid to edit it. The weight and width sliders also show interpolated previews. Text and Display are the endpoints of the optical size axis.
- Use **Points** to move an on-curve node or a handle. White squares indicate corners, white circles smooth nodes, and blue dots handles. Moving a node carries its handles. Tangent locking aligns opposing handles at smooth joins. Hold Shift while dragging to constrain movement. Use arrows to nudge, Shift for ten units, or enter coordinates.
- Zoom in for close points. Space-drag pans. Click the percentage to fit. P toggles points and C toggles the curvature comb. The join count flags smooth points with more than two degrees of tangent change. It cannot certify smooth curvature.
- **Measure** shows horizontal ink runs under the cursor. Hold Shift for vertical measurements. Click Measure again to resume editing. Widths, bearings, area and thickness use sampled cubics. Ink percentage uses signed path area over advance times ink height and can count overlapping strokes twice.
- Overlays compare the original wordmark a, the frozen Lab baseline, 2.0 at the selected axes, and optionally normal-width Inter from the local Inter 4.1 download.
- Live proof covers the Latin workbench set. It uses source curves, advances and resolved pairs. Composites display their components and inherit edits to base shapes. Composite spacing, anchors and marks remain at their baseline values. Only simple outlines are directly editable. A bearing change adjusts advance, and changing the left bearing also translates the outline. The pair field edits an exception at this master. Kerning toggles only the word proof.
- Use **Save** for the selected cut, or Command-S. Changes persist in `lab/roman.json` or `lab/italic.json`. Prior saves go to `build/lab/history/`. Undo and redo are per cut and per session. **Reset glyph** returns the current glyph at this master to the Lab baseline. To remove a pair adjustment enter its base value.
- **Build font** saves and compiles the active cut and downloads its TTF. Both variable TTF and WOFF2 builds, plus the edited Glyphs sources, are in `build/lab/roman/` and `build/lab/italic/`. Last build and Compare show the most recent compiled files. The live preview does not apply OpenType substitution or TrueType conversion. Check the compiled proof after spacing and contour changes. Manual edits are applied after the automatic clearance pass.

## Sources and tests

`a.json` holds 24 compatible upright cubic outlines keyed by optical size, width and weight. Width masters are 85, 100 and 115. The generator balances curvature around the bowls and shoulder, moving italic extrema with their handles before leaning. The Lab baseline stores the resulting drawings for point editing, including independent italic masters. The 66 symbol pairs in `symbol-spacing.json` have additional clearance at the 48 master locations. Each row runs through upright then italic, optical sizes 14 and 32, weights 300, 400, 620 and 900, and widths 85, 100 and 115 in that order, with width changing fastest. Save files use absolute final coordinates. Recheck overrides after any baseline change.

Regenerate the baselines after changes to the recipe, drawing sources or generator, then restart the server and reload any open Lab tabs. Save edits first. The generator reapplies the saved changes to the builds.

```sh
.venv/bin/python tools/lab_font.py
.venv/bin/python tools/test_lab.py -v
node lab/test.mjs
.venv/bin/python tools/lab_proof.py
```

The Python checks cover axes, character maps, accented spacing and compilation of an isolated edited master with kerning exceptions. The Node checks sample browser geometry at 80 positions per cut, test basic Latin letters and digits for tangent errors and compare curvature on both sides of seven joins in the a. Use a recent Node version with ES module syntax detection. The proof script typesets the builds and refreshes `build/lab/Raveo-Lab-draft.zip`. These commands work locally without installing or publishing fonts.
