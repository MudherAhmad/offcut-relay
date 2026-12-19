# Offcut Relay | Mudher Ahmad
**Arbiter Hacks V1 · Rethinking Waste**

**Elevator pitch:** Check the offcut rack before opening a new sheet. Offcut Relay compares two cut layouts for the same order and shows where every part can go.

## Inspiration
A shop can have usable leftovers and still open a fresh sheet. Small pieces are easy to overlook, and a near fit stops being a fit as soon as the cut takes up space.

## What it does
Enter rectangular offcuts, the cut list, the fresh-sheet size and kerf in millimetres. See two plans for exactly the same order: new sheets only, and offcuts first with fresh stock as a fallback. The diagrams identify the source of each part and show the reserved kerf space. If no stock fits a part, the planner reports it rather than showing a complete job.

## How I built it
The single-page app uses HTML, CSS, JavaScript and SVG, with a deterministic rectangle-packing heuristic. It sorts parts by area, looks for a tight fit in disjoint free rectangles, allows 90° rotation and reserves kerf on the right and bottom edges. This is a conservative planning model, not machine instructions, a globally optimal cutting plan, or a grain-aware optimizer. AI tools assisted development and review; no AI model decides the fit at runtime. The starting implementation was built with Manus; other AI tools were used for feedback and testing, not as evidence of actual workshop results.

## Rethinking Waste: what I measure
The problem is usable workshop offcuts being overlooked and new sheets being opened unnecessarily. The benchmark uses the same dimensions, cut list, and kerf for both plans. In the included synthetic case, both plans cover all five parts; the offcut-first plan makes all five from leftovers and opens zero new sheets rather than one. The near-fit example changes only the fit conditions and shows fresh stock still being needed. I report the share of parts sourced from remnants and the change in fresh sheets opened for fully covered jobs. These are simulated results, not measured waste diversion, carbon savings, or cost savings.

## What's next
Pilot on real cut lists and physically measured, same-material offcuts. For each order, record which recommended offcuts were actually used, how many new sheets were opened, and how much usable material remained. Compare those observations with the simulated plan and document mismatches.
