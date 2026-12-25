# tnote development notes

## 2026-12-24

Solfege notes:
D J R K M F P S B L T Z

This is the last shift! Better than the letters representing numbers. Learn the twelve sounds, each with a distinctive letter, and you can sing the music.

## 2026-12-18

Rethinking tnote: A, B and C as notes (pitches, let's call them pitches instead of pitch classes, because that complicates things, although now I get the subtlety with the octave) complicate things. You cannot tell the pitch apart from the octave and the time, cleanly.

What if we inverted it? The note itself, a number, could be represented by an uppercase letter (which is very visible), and octave and time markings can go as numbers. O would be silence.

 1 0b r1 3 5 6cd 8h 6 5b A

 1 O2 4A C E F34 H8 F E2 J

And digitations? They could also be numbers, but going on top of the pitch class itself.

And multiplication, what if we just make it explicit with * when there's just a multiplicand, and with a multiplicand with / when there's a fraction? Heck, we could even be explicit about division. This dumbing it down could make it work for me. The only one that was already natural without a symbol was the octave as a positional higher thing, but as number.

It's crazy how music, at this abstract level removing all the dirt and funk from the sine wave, is frequencies (which are oscillation speeds) lasting fractions of time.

What if ligatures continue to make it obvious what they connect to?

And what if what aligns is not the octave, but the actual pitch class, in the pretty printing?

```
 1 R1  O*4
            1 2 3 4    5   4 3   5
 1 R2  O/2 4A C E F3/4 H/8 F E/2 J

                             6   7   8
 2 R1  O*2              O/2 4H   J   L
       1    4     5 4 3 2 3  2 1 3 4 3  2
 2 R2  4C/2 H_H/4 J H F E F  E C A C A 3L
```

Without digitation

```
 1 R1  O*4
 1 R2  O/2 4A C E F3/4 H/8 F E/2 J

 2 R1  O*2              O/2 4H   J   L
 2 R2  4C/2 H_H/4 J H F E F  E C A C A 3L
```

We could even remove the ligatures if we wanted and just do the math in advance. Still, we can leave them too, it's just a stylistic issue, but the need for ligatures is at least half lost with this notation.

```
 1 R1  O*4
 1 R2  O/2 4A C E F3/4 H/8 F E/2 J

 2 R1  O*2             O/2 4H   J   L
 2 R2  4C/2 H3/4 J H F E F  E C A C A 3L
```

One more bar

```
        9      0   9  8    0  6  9    0   9
 3 R1  5A3/4   C/8 A 4L/2 5E 4J 5C3/4 E/4 C A
        1     4        5   4   3 4    2
 3 R2  3J/2  4G       H3/2 G/4 E G/2  C
```

And we can just use the multiply sign too if there's a divisor


```
 1 R1  O*4
            1 2 3 4     5   4 3   5
 1 R2  O/2 4A C E F*3/4 H/8 F E/2 J

                             6   7   8
 2 R1  O*2              O/2 4H   J   L
       1    4     5 4 3 2 3  2 1 3 4 3  2
 2 R2  4C/2 H*3/4 J H F E F  E C A C A 3L

        9      0   9  8    0  6  9     0   9
 3 R1  5A3/4   C/8 A 4L/2 5E 4J 5C*3/4 E/4 C A
        1             5          4   3 4     2
 3 R2  3J/2  4G       H*3/2      G/4 E G/2   C
```

If this was to be properly shown, pitch classes would have double width and double height than octaves and durations, to make alignments (pretty printing) clearer.

How would guitar chords look in the new tnote?

For drums, one line for bass, one for snare, one for high hat with modifiers, one for crash and ride, one for Tom's unless the fills very involved

Tablatures could just be digitations with an extra digit, one of them representing the finger, the other the string.
