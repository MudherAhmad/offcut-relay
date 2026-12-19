# Offcut Relay
**Mudher Ahmad · Arbiter Hacks V1 · Rethinking Waste**

Before opening a new sheet, see if the offcuts already on the rack will fit. Offcut Relay displays two cut plans for the same job: **offcuts first** (fresh stock if needed) and **new sheets only**.

## Run locally
From this directory, serve the static files:
```sh
python3 -m http.server 8000
```
Open <http://localhost:8000/>. No package install, build step, account, or workshop-system connection is needed.

## Reproduce the sample results
| Preset | Parts from offcuts | New sheets, offcuts first | New sheets, baseline |
| --- | ---: | ---: | ---: |
| Offcuts cover the job | 5 / 5 | 0 | 1 |
| Kerf at the limit | 1 / 2 | 1 | 1 |
| Need new stock | 0 / 3 | 1 | 1 |

All three presets are synthetic, use a single material and thickness, and both plans fulfill every requested part. Run engine tests with `node --test` (Node 20+ recommended).

## Method and limitations
The engine sorts rectangular parts by area and fits them into disjoint free rectangles, with optional orientation determined by 90° fit and a conservative kerf reservation on the right and bottom per part. It is a heuristic, not a proof of globally optimal packing. It does not model grain, defects, blade passes, machine limits, costs, or emissions. Remaining area is not automatically scrap. Confirm actual stock and procedures with a qualified operator before any real work.

## Measuring impact
Compare identical orders and show pieces sourced from offcuts, fresh sheets opened, and unplaced parts. In a workshop pilot, record the offcuts actually used and sheets actually opened. Don't confuse model output with landfill diversion or measured savings.

## Credits
Mudher Ahmad. AI-assisted implementation and quality review; Manus supplied the starting implementation. No AI model is invoked for layout generation.
