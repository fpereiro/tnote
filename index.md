## tnote

> "Y es música, música, siempre, sí." -- Norberto Napolitano

tnote is a textual musical notation. It is based on the following principles:

1. **Use text to represent music**: tnote uses an open text format to represent and transmit music. The format is humanly readable and writable; it is also easily parseable by computers, facilitating both analysis and artistic creation with the help of computers.
2. **Treat all twelve notes as equal citizens**: tnote uses a single letter to represent each of the twelve notes of the [octave](https://en.wikipedia.org/wiki/Equal_temperament). There is no concept of sharps or flats.
3. **Make each note have its own unique syllable to read it**: the notation suggests twelve distinct syllables to sing each of the twelve notes, allowing for dodecaphonic solfege.
4. **Use the graphical & interactive possibilities of the digital age**: the widespread availability of computers allows faithful reproduction of alternate graphical arrangements to express music. While tnote is textual, the tnote interface it uses colors and levels of scale to make the music more readable and memorable. A digital music notation allows for interactivity, which can be an aid to learning and memorizing. The tnote interface allows reproduction of individual notes, voices and entire pieces, to assist reading and to allow exploration.
5. **Stimulate the exploration of novel approaches to notate music**: the standard musical notation is a refined and time-tested tool for reading and writing music. This project considers, however, that the time is ripe to explore alternatives and improvements to it. tnote is a contribution to this latent potential.

## Using tnote

The tnote interface runs on any modern browser and requires no installation. You can find the latest version [here](https://fpereiro.github.io/tnote/tnote/tnote.html). If the interface and this document ever disagree, the notation described here is the authoritative one.

tnote uses Keith Horwood's amazing [audiosynth library](https://github.com/keithwhor/audiosynth) to generate synthetized piano sounds.

## Demo

The opening of Bach's Prelude & Fugue I (BWV 846), played in the tnote interface.

<video src="demo/tnote-demo.mp4" poster="demo/tnote-demo.jpg" controls playsinline preload="metadata" width="100%"></video>

## Notational principles

1. Notes are organized in voices. A voice is a continuous sequence of notes belonging to a certain instrument. There can be more than one voice per instrument simultaneously.

2. The [pitch class](https://en.wikipedia.org/wiki/Pitch_class) of a note is expressed as a capital letter, which is the initial of its syllable in the dodecaphonic solfège (see below):

   - The letter `D` (*do*) represents `C`.
   - The letter `J` (*jo*) represents `C#` or `Db`.
   - The letter `R` (*re*) represents `D`.
   - The letter `K` (*ka*) represents `D#` or `Eb`.
   - The letter `M` (*mi*) represents `E`.
   - The letter `F` (*fa*) represents `F`.
   - The letter `P` (*pe*) represents `F#` or `Gb`.
   - The letter `S` (*sol*) represents `G`.
   - The letter `B` (*bu*) represents `G#` or `Ab`.
   - The letter `L` (*la*) represents `A`.
   - The letter `T` (*te*) represents `A#` or `Bb`.
   - The letter `Z` (*si*) represents `B`.
   - The silence (rest) is represented by the letter `O`.

3. The [octave](https://en.wikipedia.org/wiki/Octave) of the note is expressed as either a number or a color (or both):

   - The first octave is represented by either `1` or the color red.
   - The second octave is represented by either `2` or the color orange.
   - The third octave is represented by either `3` or the color yellow.
   - The fourth octave is represented by either `4` or the color green.
   - The fifth octave is represented by either `5` or the color blue.
   - The sixth octave is represented by either `6` or the color indigo.
   - The seventh octave is represented by either `7` or the color violet.

   The octave starts at the pitch class `D` (C), following [scientific pitch notation](https://en.wikipedia.org/wiki/Scientific_pitch_notation). For example, middle C is `4D`, and [A440](https://en.wikipedia.org/wiki/A440_(pitch_standard)) is `4L`.

4. The [value](https://en.wikipedia.org/wiki/Note_value) (duration) of the note is expressed relative to the beat, either as a multiplier (`*2`, two beats; `*3/4`, three quarters of a beat) or as a divisor (`/2`, half a beat).

5. Chords are expressed as a single note segment with the note letters being written in succession, from the lowest to the highest. The octave of the segment belongs to that of the *lowest* note. Each letter that is not higher than the previous one goes up an octave; each `+` between two letters adds a further octave.


## The tnote file format

The tnote format is designed to be easy to write and moderately readable, while being very compact. This is how a tnote file looks like:

```
author         Johann Sebastian Bach
title          The Well Tempered Clavier - Book 1 - Prelude & Fugue I - BVW 846
version        20241025
transcription  Federico Pereiro <fpereiro@gmail.com>

section_title  Prelude I
bpm            92
bpb            4

(notes go here)

section_title  Fugue I
bpm            60
bpb            4

(notes go here)
```

The header lines (`author`, `title`, `version`, `transcription`, `source`...) are a key followed by its value. Each `section_title` line starts a new section, which lasts until the next one; sections are played one after the other. `bpm` stands for *beats per minute*. `bpb` stands for *beats per bar*. If a bar contains four beats, then `bpb` will be 4.

As for the `notes`, they are organized in `voices`. A voice line lists all the notes belonging to a certain voice and a certain bar. This is the basic structure:

```
 NN NAME  notes...
```

`NN` stands for the bar number. `NAME` is the name of the voice, which starts with a capital letter (for example, `R1` if it's the first voice of the right hand of a piano piece, or `L2` for the second voice of the left hand). Here's an example:

```
 1 R2  O/4 4S/4
```

Notes are separated by spaces. Multiple spaces can be used to align the notes in a more readable way. Here's an example of an entire bar in *unabridged notation*:

```
 1 R    O/2  4S/4 5D/4 5M/4 4S/4 5D/4 5M/4 O/2  4S/4 5D/4 5M/4 4S/4 5D/4 5M/4
 1 L1   O/4 4M*3/4_    4M*1                O/4 4M*3/4_    4M*1
 1 L2  4D*2                               4D*2
```

As for the notes, this is how you write them:

- Start with the octave, which is a number between `1` and `7`. Middle C is in octave `4`.
- Immediately after, place the pitch class of the note, which is one of `D J R K M F P S B L T Z`. For example, middle C would be written `4D`; the G above it, `4S`; and the B below it, `3Z`.
- If the note is a rest, you write `O` and don't add an octave.
- If the note is a chord, start with the octave of its lowest note, then write the letters of the chord sorted from low to high. Each letter that is not higher than the one before it goes up to the next octave: `3BZK` is G#3, B3 and D#4; and `4ZB` is B4 and G#5. If between two contiguous notes of the chord there's a jump of more than an octave, put a `+` between them for each extra octave: `3RM` is D3 and E3, `3R+M` is D3 and E4, and `3R++M` is D3 and E5.
- Next goes the value (duration), relative to the beat (in most pieces, the quarter note). A multiplier is written with `*`: `*1` is one beat, `*2` is two beats (a half note), `*3/4` is three quarters of a beat. A divisor is written with `/`: `/2` is half a beat (an eighth note), `/4` is a quarter of a beat (a sixteenth note), and `/6` is a sixth of a beat (a sixteenth note in a triplet).
- There are a few symbols, written after the value, to indicate certain modifications to the note:
   - `_` indicates this note is [tied](https://en.wikipedia.org/wiki/Tie_(music)) to the next one, which must have the same pitch. When a note is tied over bars, a `_` can also be added to the beginning of the note in the second bar, as a reminder (`_T/2`).
   - `^` indicates a [fermata](https://en.wikipedia.org/wiki/Fermata).
   - `~` indicates a [mordent](https://en.wikipedia.org/wiki/Mordent).
   - `!` indicates a [trill](https://en.wikipedia.org/wiki/Trill_(music)).
- Regarding the spacing of notes, tnote is oblivious to multiple spaces. However, I employ two rules to [pretty print](https://en.wikipedia.org/wiki/Prettyprint) its content. The two rules are:
   1. Notes on the same bar that are on different voices and start at the same time should be horizontally aligned. The alignment is done on the pitch letter (or the `O` of a rest; for a chord, the letter of its lowest note), not on the octave number that may precede it, which sticks out to the left. For example, in `4D*2` below `O/2`, the `D` goes right below the `O`. This keeps the columns of letters clean whether or not the octave is written.
   2. If there's no overlap between two notes in different voices, then the note that starts later should be pushed to the right until its starting voice avoids overlap with the other note.
   - In other words: *notes from different voices that are aligned start at the same time; and notes from different voices that overlap graphically must also overlap in sound.* For rule #1, the reverse is also true: if two notes start at the same time, they should be aligned; but for rule #2, it is possible for two notes that overlap in time to not overlap in space; however *the converse cannot be true*.

The notes in a tnote voice can be abridged in the following ways:
   - Within a bar, if the previous note in the same voice has the same octave, the octave can be omitted. For a chord, the octave that carries over is that of its lowest note.
   - The octave never carries over from one bar to the next: the first note of each voice in each bar must always have its octave, even if it is the same as that of the last note in the previous bar. If a bar starts with rests, the octave goes on its first note. This way, every bar can be read on its own.
   - Within a bar, if the previous note in the same voice has the same value (duration), the value can be omitted.
   - The value doesn't carry over from one bar to the next either: the first note (or rest) of each voice in each bar must have its value, unless that value is one beat (`*1`). A first note without a value lasts one beat.
   - Rests don't change the octave that carries over.
   - Nothing carries over from one section to the next.
   - Abridged notation is the default, but it is entirely optional. It is important to understand that the abridged notation is designed to *not* generate any ambiguities.
   - Besides being shorter, the abridged notation allows to see more clearly the changes in octave and duration between notes.

```
 1 R    O/2  4S/4 5D M 4S 5D M O/2  4S/4 5D M 4S 5D M
 1 L1   O/4 4M*3/4_  M*1       O/4 4M*3/4_  M*1
 1 L2  4D*2                    D
```

- Fingerings can be optionally added on a line of their own, right above the voice they belong to. Each digit goes directly above the letter of the note it fingers; in a chord, above the letter of each note.
- For representing fingerings, we use the following digits:
   - `1` corresponds to the left pinky.
   - `2` corresponds to the left ring finger.
   - `3` corresponds to the left middle finger.
   - `4` corresponds to the left index finger.
   - `5` corresponds to the left thumb.
   - `6` corresponds to the right thumb.
   - `7` corresponds to the right index.
   - `8` corresponds to the right middle finger.
   - `9` corresponds to the right ring finger.
   - `0` corresponds to the right pinky.

```
              6    7 9  6  7 9       6    7 9  6  7 9
 1 R    O/2  4S/4 5D M 4S 5D M O/2  4S/4 5D M 4S 5D M
             3                      3
 1 L1   O/4 4M*3/4_  M*1       O/4 4M*3/4_  M*1
        1                      1
 1 L2  4D*2                    D
```

- For a single note with an ornament, the digits written right after the note's own finger (above its value and ornament marks) finger the ornament. For example, `89` above `S~` means that `S` is played with `8` and the upper note of the mordent with `9`.

- In the [Major System](https://en.wikipedia.org/wiki/Mnemonic_major_system), each of these ten digits is associated with a distinct consonant sound, which gives each finger its own syllable (see the section below on digital solfège).

- Note: the digitations shown in the list of available music are my own and should *not* be considered authoritative.

## Available music in tnote format

[List of available pieces](https://github.com/fpereiro/tnote/tree/master/music).

## On the letters and sounds for each pitch class

I love mental play (singing the notes of a melody or a harmony in my head) know and use the traditional solfège (do-re-mi-fa-sol-la-si), but it only has seven notes. The black keys have no names and singing "flat" or "sharp" breaks the stride of the solfège. This, over time, made me way less confident when playing music that uses lots of black keys.

So I assigned five sounds to the black keys. The sounds are nonsensical, but they are chosen to start with different letters than the traditional seven sounds. The five sounds are:

- *jo* (for C sharp or D Flat)
- *ka* (for D sharp or E flat)
- *pe* (for F sharp or G flat)
- *bu* (for G sharp or A flat)
- *te* (for A sharp or B flat)

The entire dodecaphonic scale, in solfège, is then:

**do jo re ka mi fa pe sol bu la te si**

From these syllables, and by changing *si* for *zi*, we get an unique letter for each pitch class. Previous versions of tnote used numbers, which are less arbitrary but harder to pronounce. I believe the investment of learning twelve distinct, readable sounds, is meager compared to what it delivers notationally.

## Digital solfège

I'm experimenting also with singing the digitation of each voice, which could be called **digital solfège**. By being able to pronounce the digitations, my hope is that they will be easier to memorize and retain. I have chosen to use the five vowels to represent the five fingers. Since I'm a native Spanish speaker, I choose the [Spanish sounds](https://en.wikipedia.org/wiki/Help:IPA/Spanish) for the vowels (`aeiou` in IPA). Each vowel is prepended by a consonant that is quite distinct in sound from the others; I took these consonants from the [Major System](https://en.wikipedia.org/wiki/Mnemonic_major_system). As a result, each of the ten fingers is associated with a syllable that is easy to pronounce and distinct from the others.

- `ta` corresponds to the left pinky.
- `ne` corresponds to the left ring finger.
- `mi` corresponds to the left middle finger.
- `ro` corresponds to the left index finger.
- `lu` corresponds to the left thumb.
- `sha` corresponds to the right thumb.
- `ke` corresponds to the right index.
- `fi` corresponds to the right middle finger.
- `po` corresponds to the right ring finger.
- `su` corresponds to the right pinky.

To perform digital solfège, sing the melody of the voice (using the original note pitches and durations) but singing the sound corresponding to the finger which plays the note. This is directly applicable to the piano or any instrument where each note is played with one finger.
