# Golden files

The files in `expected/` were made by running the Python original (`wheelchair-mount-generator`, `mount.py`) on the inputs in `inputs/` and on the sample files in `samples/`.
`manifest.json` lists each case: the arguments, the exit code, and the expected stdout file.

- `check` cases: one clean case (`ok_*`), one case per rule ID (`mnt0*`, `sample_MNT*`), and edge cases (ties that round to even, int and float literals, duplicate keys, integer-like keys, NaN, bad JSON, empty file).
- `load` cases: every preset, large and small masses, and the usage errors (zero, negative, NaN, unknown preset).
- `presets`: the stdout and the written `mount_presets.json`.
- `geometry.json`: derived sizes, bounding boxes of parts a and b, half depth, and the load moment for each preset and four extra settings.
- `format.json`: Python text for `.0f`, `.1f`, `.2f`, `:g`, and `repr` of 152 numbers.

The tests compare text files after they change CRLF to LF. Numbers in `geometry.json` are compared after rounding to 9 decimals.
