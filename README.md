WARNING: Do not let a mount block the brakes, wheels, controls, or the user's transfer path. A loose or broken mount can drop the device onto the user. This is not a medical device, and it is not load tested.

# wheelchair-mount-generator-js

[![ci](https://github.com/andrew-myers-collab/wheelchair-mount-generator-js/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-myers-collab/wheelchair-mount-generator-js/actions/workflows/ci.yml)

## Problem
Wheelchair users often want a phone, cup, or tablet within reach, but frame tubes differ in diameter and bought mounts may not fit. The Python project `wheelchair-mount-generator` makes a two-part tube clamp with a phone cradle, cup holder, or tablet ledge from a few measurements. This project is the same tool in JavaScript (Node 22, no dependencies). It validates the settings with the same rule IDs, writes the same preset file, and estimates the load moment. It gives the same text and the same exit codes as the original on the same inputs, so a reader can compare the two implementations. It is a planning aid. It is not a medical device, and it is not load tested.

## Quick start
```
node bin/cli.js check samples/my_cup.json       # validate your own settings
node bin/cli.js presets                         # validate the 6 presets, write presets/mount_presets.json
node bin/cli.js load CUP-22 --mass-g 400        # moment at the tube axis
node bin/cli.js demo                            # check the sample files, print one load example
node --test                                     # 120 tests
```
Node 22 or newer. No `npm install` step. The `render` command and the OpenSCAD model are not in this project (see "Differences from the original").

## Sample of real output
Output of `node bin/cli.js demo` and `node bin/cli.js presets`:
```
Wheelchair mount generator. Not a medical device. Not load tested.
  samples/my_cup.json: OK (exit 0)
  samples/invalid/MNT010.json: MNT004: 'clamp_width' = 12 is outside 15..40
  samples/invalid/MNT011.json: MNT011: clamp_wall 4 is under 5.2 (wall around the bolt is under 2 mm)
  samples/invalid/MNT012.json: MNT012: cup_bottom_diameter must be at most cup_top_diameter - 5
  samples/invalid/MNT013.json: MNT013: cradle_lip covers too much of the screen (over device_width / 4)
  samples/invalid/MNT014.json: MNT014: arm_length is too long for a plastic clamp; use 84 mm or less
  samples/invalid/MNT015.json: MNT015: arm_length over 60 mm is not allowed for a tablet
  samples/invalid/MNT016.json: MNT016: tube diameter is not near a common size; measure your tube with a caliper (exit 0)
CUP-22 with 400 g: moment 0.40 N*m at the tube axis. Not load tested. Check the clamp often. Do not mount anything heavier than this example.
Demo result: 8 of 8 sample files gave the expected result.

Wheelchair mount generator. Not a medical device. Not load tested.
Wrote presets/mount_presets.json (6 synthetic presets, all valid)
  CUP-22: bore 24.2 mm, clamp OD 34.2 mm, arm 40 mm
  CUP-25: bore 27.4 mm, clamp OD 37.4 mm, arm 40 mm
  PHONE-22: bore 24.2 mm, clamp OD 34.2 mm, arm 40 mm
  PHONE-19: bore 21.0 mm, clamp OD 31.0 mm, arm 0 mm
  TABLET-25: bore 27.4 mm, clamp OD 37.4 mm, arm 30 mm
  PHONE-32: bore 33.8 mm, clamp OD 43.8 mm, arm 40 mm
```
The `demo` exit code is 0 when each sample file gives the expected first rule, and 1 if not.

## Parameters
All lengths in mm, angles in degrees. Tube axis along Z, accessory side is +X.

| Parameter | Applies to | Range | Default |
|---|---|---|---|
| tube_diameter | all | 15.0..35.0 | 22.2 |
| liner_allowance | all | 0.0..3.0 | 1.0 |
| clamp_width | all | 15..40 | 25 |
| clamp_wall | all | 3..8 | 5 |
| clamp_gap | all | 2..6 | 3 |
| bolt_size | all | M4, M5, M6 | M5 |
| arm_length | all | 0..120 | 40 |
| accessory | all | phone, cup, tablet | cup |
| tilt_angle | phone, tablet | 0..60 | 20 |
| device_width | phone, tablet | phone 55..95, tablet 140..280 | 78 / 180 |
| device_thickness | phone, tablet | phone 7..16, tablet 6..14 | 11 / 9 |
| cradle_lip | phone, tablet | 3..15 | 6 / 8 |
| cradle_height | phone | 50..140 | 90 |
| cup_top_diameter | cup | 55..100 | 85 |
| cup_bottom_diameter | cup | 45..90 | 65 |
| cup_depth | cup | 50..120 | 80 |
| holder_wall | cup | 2.0..5.0 | 2.4 |

`check` needs every key of the chosen accessory and rejects keys of other accessories. See `samples/my_cup.json`.

## How to measure a tube
1. Use a caliper on the bare tube, not on tape or paint.
2. Measure the outer diameter at three places and write down the largest value.
3. Enter it as `tube_diameter`. Common sizes are 19.0, 22.2, 25.4, 28.6, and 31.8 mm. `check` warns (MNT016) when your value is not within 0.5 mm of one of them.
4. The bore is `tube_diameter + 2 * liner_allowance`. The liner allowance leaves room for a rubber strip.

## Bolts and nuts
| Bolt | Hole | Nut across flats (+0.3) | Head | Nut trap depth |
|---|---|---|---|---|
| M4 | 4.4 | 7.3 | 7.0 | 3.7 |
| M5 | 5.4 | 8.3 | 8.5 | 4.5 |
| M6 | 6.4 | 10.3 | 10.0 | 5.3 |

Two bolts at +-Y hold the halves together. The bolt axis runs along X. Half b holds the hex nut traps. The widths across flats follow ISO 4032:2023 (8 mm for M5, 10 mm for M6 in the main range, 7 mm for M4 in an annex of that edition). Thread names follow ISO 262:1998. The tool does not check the actual fit of your hardware.

## Load moment rule and why there is no limit
`M = m * 9.81 * r / 1000` in N*m, with m in kg and r in mm. r is the distance from the tube axis to the accessory center: `clamp OD / 2 + arm_length + accessory half depth`. For a cup the half depth is the outer top radius. For a phone or tablet it is half of the holder size along X before the tilt.

The tool prints the number and a plain warning. It gives no pass or fail limit, by design. A print has no tested strength: material, print direction, layer bonding, bolt torque, and tube finish all change the result. A limit from this tool would look like a rating, and this project has no test data to back one. It does not test to the ISO 7176 series.

## Validation
| ID | Rule |
|---|---|
| MNT001 | Unknown key, or key of another accessory |
| MNT002 | Missing key |
| MNT003 | Value is not a number |
| MNT004 | Value out of range |
| MNT005 | Choice not allowed |
| MNT010 | clamp_width < bolt head + 4 (see Limits) |
| MNT011 | clamp_wall < hole / 2 + 2 |
| MNT012 | cup_bottom_diameter > cup_top_diameter - 5 |
| MNT013 | phone: cradle_lip > device_width / 4 |
| MNT014 | arm_length > 3 * clamp OD |
| MNT015 | tablet with arm_length > 60 |
| MNT016 | tube_diameter not within 0.5 of a common size (warning only, exit 0) |

Range checks run first. Rules MNT010 to MNT015 run only when all ranges pass. `samples/invalid/` has one file per rule with only that defect.

Exit codes: 0 OK, 1 validation failed, 2 usage error, unknown preset, or unreadable file.

## Design notes
- Layout: `src/mount.js` holds the rules, geometry, and load moment. `src/cli.js` holds the commands. `bin/cli.js` is the entry point. CommonJS, no dependencies.
- The Python original prints numbers with `str.format`. Python rounds an exact tie to even (`24.25` with one decimal gives `24.2`). JavaScript `toFixed` rounds it up. `src/pyfmt.js` formats with exact integer math (`BigInt`) so the text is the same. It also gives Python `:g` and `repr(float)` text.
- The error text of MNT004 prints the value as the file wrote it (`140.0` is not `140`). `src/pyjson.js` is a small JSON parser that keeps the int or float form, the key order of the file, and accepts `NaN` and `Infinity` as Python does.
- The command line follows Python `argparse`: `--mass-g=400`, a prefix such as `--mass`, and exit 2 for every usage error.
- `expectedBbox` ports the bounding box formulas of the original for parts a and b. No command uses it here. The original uses it to check rendered STL files. A golden test compares it with the original.
- Golden files in `golden/` come from the Python original. See `golden/README.md`.

## Differences from the original
- Not ported: the `render` command, the OpenSCAD model `mount.scad`, STL reading and checks, PNG checks, and the sample render images. Reason: they need OpenSCAD, and the task excludes OpenSCAD models and image files. The `render` command gives a usage error (exit 2) here.
- Not ported: `phone_inner`, a helper of the original that no command or rule uses.
- Added: the `demo` command (the original has none). It checks the sample files and prints one load example. It writes no file.
- The cause text of an unreadable file on stderr is not the same as in Python. Stdout and exit codes are the same.
- The `-h` text is not the same as the `argparse` text of Python.
- A JSON file that nests objects very deep can crash Python with a recursion error. This port does not guard against that case either.
- Samples: the original keeps `my_cup.json` in its top folder. Here it is `samples/my_cup.json`.

## Limits
- No quick-release or swivel joints, no mounts for controls, trays, or medical equipment, non-round tubes.
- No strength, crash, or load claim. No fit claim for any wheelchair model.
- MNT010 cannot trigger with the ranges in the table: the smallest clamp_width is 15 and the largest bolt head limit is 14. The rule stays in the code and a test calls it directly. `samples/invalid/MNT010.json` stops at MNT004.
- The cup joins the arm along a narrow strip at its rim. With arm_length 0 the accessory sits on a small saddle block. These joints are small. Check them often.
- This port does not build or render a model. It does not check any printed part.
- The load moment ignores the tilt and the accessory joint.

All data is synthetic.

## License
MIT. See `LICENSE`.
