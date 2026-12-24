# From a dam to a lamp

Electricity, followed from the river to the light in your window, drawn and run entirely from code. Water falls down a pipe and spins a wheel. The wheel spins 100 magnets past copper. A transformer lifts the voltage to 500,000 for the long lines, and the grey can on the street pole brings it down to 240. Then the can opens up, so you can see how.

No 3D models, no textures, no image files, no sound files. The shapes, the motion, the drawing and the sound come from the code in this folder, with three.js vendored for WebGL.

**Live:** https://emmyb0yy.github.io/dam-to-home/

Demo videos: [landscape](media/dam-to-home-x-landscape-1920x1080.mp4) and [portrait](media/dam-to-home-ig-portrait-1080x1920.mp4).

## Run it

```
python3 serve.py
```

Then open http://localhost:8000. Any static server works; the page only needs http because it uses ES modules. Nothing to install.

## What you can do

- **Film** (F) plays the whole trip, river to lamp. Touch anything and it hands the controls to you.
- **Chapters** (arrow keys): Dam, Water, Wheel, Generator, Step up, Lines, Street, 01 First coil, 02 Field, 03 Second coil, Home.
- **Steady current** (D): swap the flipping current for steady current. The field stops changing, the second coil gets nothing, and the lamp goes out.
- **Take apart** (A): the steel loops and the three layers of the coil slide out, then go back.
- **Power used**: drag it and the gates at the wheel open or close, while the wheel keeps its speed.
- **Speed**: real, 1/60 or 1/240. **Labels** (L), **Sound**. Space pauses. Drag to orbit, scroll to zoom.

## How the transformer works, in four lines

1. Current in the first coil flips direction 120 times a second (60 cycles, two flips each).
2. That makes a magnetic field in the steel core that grows, dies and turns round.
3. A changing field pushes on every turn of wire around it. The second coil has 30 times fewer turns, so it gets 30 times fewer volts, and can give 30 times more amps.
4. The power out is a little less than the power in. A transformer never makes power, and it does nothing with steady current.

## Published facts and modelled values

| Quantity | Value | Source |
| --- | --- | --- |
| Grand Coulee Dam | 550 ft high, 6,809 MW, more than 21 billion kWh a year, enough for about 2 million households, the largest hydropower producer in the US | US Bureau of Reclamation fact sheet and FAQ |
| Its biggest pipes | about 40 ft across, up to 35,000 cubic feet a second, one per generator | US Bureau of Reclamation plant profile |
| Line voltage | 500 kV (the switchyard is rated 525 kV) | US Bureau of Reclamation; Hydro Review |
| Single-phase step-up transformers | yes, as drawn | Hydro Review |
| Lost in US transmission and distribution | about 5%, 2018 to 2022 | US Energy Information Administration |
| Pole transformer | 7,200 V to 240 V, exactly 30 to 1, centre-tapped to 120 V | Wikipedia, Distribution transformer |
| Its build | one coil and two wound steel loops, layers low, high, low; low side a full-width sheet, high side coated wire; tank of oil | ERMCO core and coil sheet; Power Partners manual |
| Efficiency at half load, 25 kVA | at least 98.95% | US rule 10 CFR 431.196 |
| Hum | 120 Hz, from steel stretching about 1 part in 100,000 twice a cycle | HyperPhysics, magnetostriction |

**Modelled** (starred on the page, not from a data sheet): 15,000 volts and 72 rpm at the generator (100 magnets at 72 rpm does give 60 cycles a second), how far the gates open, the small extra amps the core needs, how fast the dots move, and how quickly the field settles on steady current.

**Simplified on purpose:** nothing is to scale. The dam is a shortened drawing of this kind of dam, not a survey of Grand Coulee. The pole coil is drawn with fewer turns than the real one, the core's stretch is drawn thousands of times too big, and one substation stands in for several.

## Files

- `js/sim.js` the numbers: the 60 Hz cycle, the field, volts and amps, steady current
- `js/world.js` the long model: dam, pipe, wheel, generator, step-up, towers, street, house
- `js/can.js` the pole transformer, inside and out
- `js/director.js` chapters, words, camera moves and the film
- `js/overlay.js` the drawing sheet: volts, staircase, live traces, labels, controls
- `js/audio.js` the sound, live in the page and offline for the videos
- `test/sim-check.mjs` checks the numbers: `node test/sim-check.mjs`
- `tools/render-video.mjs` renders the demo videos frame by frame (needs ffmpeg, xvfb and the dev packages in package.json)

## Credits

The look follows **Inkworks** by exploraX (github.com/Moh4696/inkworks-skill), an open-source kit for ink-outlined 3D explainers, MIT licensed; its licence is in `INKWORKS-LICENSE`. three.js is MIT licensed (`vendor/three-LICENSE`). Fonts are Instrument Serif and IBM Plex, under the SIL Open Font License (`fonts/`).
