# Build prompt: electricity, from a dam to a lamp

Build an interactive 3D web page that follows electricity **from a dam to a lamp in one unbroken shot**, as an engineering drawing that moves. The heart of it is the **transformer**: open the grey can on the street pole and show how two coils that never touch pass power across. The reader can take over at any moment.

## Hard rules

- **Everything procedural.** No 3D models, no textures, no image files, no audio files. Geometry, drawing and sound are all generated in code.
- **three.js (WebGL)**, vendored locally, ES modules, no build step. It runs from a plain static server with bundled OFL fonts and loads nothing from outside.
- **60 fps** on a recent laptop. One page that fits the window, with a portrait arrangement for phones.
- **No em dashes.** Plain words for someone who has never thought about where electricity comes from.

## Facts (use these exactly)

- Grand Coulee Dam: largest hydropower producer in the US; more than 21 billion kWh a year, about 2 million homes; its biggest pipes are about 40 feet wide and carry up to 35,000 cubic feet a second; power leaves at 500,000 volts through single-phase step-up transformers.
- The US loses about 5% of its electricity in transmission and distribution.
- Street transformer: 7,200 V in, 240 V out, exactly 30 to 1, centre-tapped to 120 V. 60 Hz. Shell form: one coil, two wound steel loops each cut into two halves, concentric layers low, high, low. The low-voltage winding is a wide sheet, the high-voltage one is thin wire. Tank full of oil.
- The hum is 120 Hz: the steel stretches about 1 part in 100,000, twice a cycle.
- Modelled, so star them: generator at 15,000 V and 72 rpm with 100 magnets (that gives 60 Hz), gate opening, no-load amps.

## The physics must be right

- One phase angle drives everything. Field = sin, volts in and volts out = cos: **the volts follow how fast the field changes, not how big it is.** When the arrows vanish, the coils glow brightest.
- Amps out = 30 times amps in. The transformer makes no power.
- **Steady current switch:** the field runs up to one level and stays, the second coil gets one last kick and then nothing, and the lamp goes out. Switching back picks the cycle up where the field is, with no jump.
- In the generator, each copper bar reddens as a magnet passes it.
- "Power used" opens the gates at the wheel. The wheel's speed never changes.

## The look (Inkworks)

Follow exploraX's open-source Inkworks style (credit it, MIT): white drafting paper `#f8f9fb` with a faint blue grid, `MeshToonMaterial` parts in light greys with ink feature edges and a constant-width silhouette, no shadows, no glow. Far things melt into the paper. Four colours, one meaning each everywhere: blue `#2f7de1` water, grey `#7b8494` spin, ochre `#d98e04` magnetic field, red `#e5482f` volts. Instrument Serif headlines with one red italic phrase, IBM Plex Mono for numbers, IBM Plex Sans Condensed for text. Numbered drafting balloons in two columns.

## The model

One long table-top model along X, not to scale:

- a concrete gravity dam between canyon walls, a spillway with running white water, a lake, a power hall, a river
- a cut plane that slides in and opens the river end along the pipe: pale red section faces with hatching
- the pipe, a spiral case, 20 gates that swivel, a 13-blade Francis wheel, the draft tube; blue drops follow that whole path, each leaving the spiral at its own place
- on the same shaft, a rotor with 100 magnets inside a ring of copper bars, the front of the ring cut away
- three step-up transformers on a deck, lattice towers with sagging wires, a substation, wooden poles, houses, one window with a lamp
- the pole transformer: lid and bushing lift, tank drops, and inside hang two steel loops with their strip layers inked, and the coil. A front quarter of the coil cuts away to show sheet edges and rows of round wire ends. Ochre arrows on the steel grow, shrink and turn round with the field. Taken apart, the four core halves slide out first, then the three coil layers part.

## Chapters and the film (110 s, one shot, no cuts)

1. "Where does *electricity* come from?" The dam, spillway running.
2. "It starts with *falling water*" The dam opens.
3. "The water spins a *wheel*" From underneath, looking up into the blades.
4. "Magnets sweep past *copper*" From above, slowed to 1/60.
5. "Raised to *500,000 volts*" 6. "High volts, *small losses*"
7. "The grey can on the *pole*" From the ground, looking up. 8. "Now look *inside*"
9. 01 "Current flips in the *first coil*" 10. 02 "The coils *never touch*" 11. 03 "30 turns in, *1 turn out*"
12. "Now send in *steady* current": the transformer and the lit window in one frame; the lamp goes out.
13. "Flip it again and it *hums*" 14. "Taken *apart*" 15. "And the *light* comes on"
16. "From a river to a *lamp*": pull back over the whole model.

On long trips the camera lifts and pulls back so it travels instead of cutting through things.

## Around the model

- top right: **the volts here**, big, rolling as the camera moves (0, 15,000, 500,000, 7,200, 240), over a small voltage staircase with a marker for where you are
- inside the transformer: live traces of volts in, field and volts out
- bottom: play, Film, chapters, speed (Real, 1/60, 1/240), a Power used slider, and toggles for Steady current, Take apart, Labels, Sound

Draw the overlay on a 2D canvas with one painter that returns its hit boxes, so a frame-by-frame video renderer in Node (headless-gl plus a 2D canvas) draws the same page with a scripted pointer.

## Sound

Quiet. A soft bed of long low notes, and on top of it only what the picture is doing: drops in the pipe, a tick for each magnet, a hum at 120 Hz and its multiples that breathes with the field. At the steady-current switch: one clunk, then near silence. No wind, no rush, no swooshes.
