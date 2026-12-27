// tnote v3 parser: takes the text of a piece, returns a playable JSON version.
//
// Output:
// {
//   meta:     {author, title, version, transcription, ...},  // header lines
//   sections: [{title, bpm, bpb, bars, start, duration}],     // start/duration in seconds
//   notes:    [{section, bar, voice, pitch, name, octave, time, beats, start, duration, finger, ornaments, token}],
//   tokens:   [{section, bar, voice, time, beats, start, duration, text, tieIn, octaveMark, letters, durationMark, tieOut, ornaments, rest, octaves, fingers}],
//   warnings: ['...']
// }
//
// Each note:
//   section    index into sections
//   bar        bar number where the note starts
//   voice      voice name (R1, L2...)
//   pitch      MIDI number (4D = middle C = 60)
//   name       pitch in tnote, with its octave: '4D'
//   octave     1-7
//   time       start, in beats from the start of its section
//   beats      duration in beats (ties are merged into a single note)
//   start      start in seconds from the start of the piece
//   duration   duration in seconds
//   finger     fingering digit (1-5 left pinky to thumb, 6-0 right thumb to pinky) or null
//   ornaments  array of 'fermata', 'mordent', 'trill'
//   ornamentFingers  fingering digits for the ornament (see below), or []
//   token      index into tokens of the token where the note starts
//
// Each token is a note, chord or silence as written, in file order, for displaying the score:
//   octaveMark, durationMark   as written ('' when carried over); letters as written, e.g. 'MSD' or 'O'
//   octaves, fingers           one entry per character of letters (null for + and where there is none)
//   rest                       true for O
//   ornamentFingers            as in notes
//
// Ornament fingering: on a single note with an ornament, the digits written right after the note's
// own finger (above its duration and ornament marks) finger the ornament: 89 above S~ gives
// finger 8 and ornamentFingers [9], that is, S with 8 and the mordent's upper note with 9.
//
// Notes are sorted by start, then pitch. Rests are not included.
//
// Usage: node parse.js piece.txt > piece.json, or parse (text) from the browser (window.tnote.parse).

(function () {

   var LETTERS   = 'DJRKMFPSBLTZ';
   var ORNAMENTS = {'^': 'fermata', '~': 'mordent', '!': 'trill'};

   var META  = /^([a-z_]+)\s+(.*)$/;
   var VOICE = /^\s*(\d+)\s+([A-Z]\w*)\s+(.*)$/;
   var TOKEN = /^(_?)([1-7]?)([DJRKMFPSBLTZO+]+)((?:\*\d+(?:\/\d+)?|\/\d+)?)([_^~!]*)$/;

   // Exact fractions, so that durations like 1/8 + 3/8 add up without float drift.
   var gcd  = function (a, b) {return b === 0 ? Math.abs (a) : gcd (b, a % b)};
   var frac = function (n, d) {
      var g = gcd (n, d || 1);
      return [n / g, (d || 1) / g];
   }
   var add  = function (a, b) {return frac (a [0] * b [1] + b [0] * a [1], a [1] * b [1])};
   var mul  = function (a, b) {return frac (a [0] * b [0], a [1] * b [1])};
   var num  = function (a) {return a [0] / a [1]};
   var str  = function (a) {return a [1] === 1 ? a [0] + '' : a [0] + '/' + a [1]};

   var parseDuration = function (d) {
      if (d [0] === '/') return frac (1, parseInt (d.slice (1)));
      var parts = d.slice (1).split ('/');
      return frac (parseInt (parts [0]), parts [1] ? parseInt (parts [1]) : 1);
   }

   var parse = function (text) {
      var meta = {}, sections = [], notes = [], tokens = [], warnings = [];
      var section = null, fingering = null;
      var octaves = {}, durations = {}, ties = {}, bars = {};

      var warn = function (lineNumber, message) {
         warnings.push ('line ' + lineNumber + ': ' + message);
      }

      text.split (/\r?\n/).forEach (function (line, i) {
         var lineNumber = i + 1, m;

         if (line.trim () === '') return;

         if ((m = line.match (META))) {
            var key = m [1], value = m [2].trim ();
            if (key === 'section_title') {
               section = {title: value, bpm: null, bpb: null, bars: 0};
               sections.push (section);
               octaves = {}, durations = {}, ties = {}, bars = {};
            }
            else if (section && (key === 'bpm' || key === 'bpb')) section [key] = parseFloat (value);
            else meta [key] = value;
            return;
         }

         if (! (m = line.match (VOICE))) {
            // A fingering line: it belongs to the voice line right below it.
            fingering = line;
            return;
         }

         if (! section) throw new Error ('line ' + lineNumber + ': notes before any section_title');

         var bar = parseInt (m [1]), voice = m [2];
         var offset = line.length - m [3].length;
         var time = [0, 1];
         var barStart = frac ((bar - 1) * (section.bpb || 4), 1);
         section.bars = Math.max (section.bars, bar);

         // Digits of the fingering line, by column.
         var fingers = {};
         if (fingering) {
            for (var c = 0; c < fingering.length; c++) {
               if (/\d/.test (fingering [c])) fingers [c] = parseInt (fingering [c]);
            }
         }
         fingering = null;
         var used = {};

         // The octave does not carry over between bars: the first note of each voice line must have its own.
         // Neither does the value: the first note of each voice line has its own, or else lasts one beat.
         var firstNote = true;
         durations [voice] = [1, 1];
         var tokenRegex = /\S+/g, t;
         while ((t = tokenRegex.exec (m [3]))) {
            var token = t [0], column = offset + t.index;
            var p = token.match (TOKEN);
            if (! p) {
               warn (lineNumber, 'cannot read note "' + token + '" in bar ' + bar + ' ' + voice);
               continue;
            }
            var tieIn = p [1] === '_', octaveMark = p [2], letters = p [3], durationMark = p [4], mods = p [5];

            if (octaveMark) octaves [voice] = parseInt (octaveMark);
            if (durationMark) durations [voice] = parseDuration (durationMark);
            var beats = durations [voice];
            var letterColumn = column + p [1].length + p [2].length;

            var ornaments = [];
            mods.replace (/[\^~!]/g, function (s) {ornaments.push (ORNAMENTS [s])});
            var tieOut = mods.indexOf ('_') !== -1;

            var tok = {
               section: sections.length - 1, bar: bar, voice: voice,
               timeFrac: add (barStart, time), beatsFrac: beats,
               text: token, tieIn: tieIn, octaveMark: octaveMark, letters: letters, durationMark: durationMark,
               tieOut: tieOut, ornaments: ornaments, rest: letters === 'O', octaves: [], fingers: [], ornamentFingers: [],
               line: lineNumber, column: letterColumn, from: column, to: column + token.length
            };
            tokens.push (tok);

            if (letters === 'O') {
               tok.octaves = [null], tok.fingers = [null];
               ties [voice] = {};
               time = add (time, beats);
               continue;
            }
            if (letters.indexOf ('O') !== -1) {
               warn (lineNumber, 'silence inside a chord in "' + token + '"');
               letters = letters.replace (/O/g, '');
            }
            if (firstNote && ! octaveMark && octaves [voice]) {
               warn (lineNumber, 'note "' + token + '" in bar ' + bar + ' ' + voice + ' is the first of its bar and has no octave');
            }
            firstNote = false;
            if (! octaves [voice]) {
               warn (lineNumber, 'note "' + token + '" in bar ' + bar + ' ' + voice + ' has no octave, and none to carry over');
               octaves [voice] = 4;
            }

            // A chord's octave belongs to its lowest note. Each following letter goes up an octave
            // when it is not higher than the previous one; each + adds one more octave.
            var octave = octaves [voice], previous = -1, chord = [];
            for (var k = 0; k < letters.length; k++) {
               if (letters [k] === '+') {octave++; tok.octaves.push (null); tok.fingers.push (null); continue;}
               var index = LETTERS.indexOf (letters [k]);
               if (previous !== -1 && index <= previous) octave++;
               previous = index;
               var f = fingers [letterColumn + k];
               if (f !== undefined) used [letterColumn + k] = true;
               chord.push ({octave: octave, index: index, finger: f === undefined ? null : f});
               tok.octaves.push (octave); tok.fingers.push (f === undefined ? null : f);
            }

            // Digits after the finger of a single ornamented note belong to its ornament.
            if (chord.length === 1 && letters.length === 1 && ornaments.length && chord [0].finger !== null) {
               for (var c2 = letterColumn + 1; c2 < column + token.length && fingers [c2] !== undefined; c2++) {
                  tok.ornamentFingers.push (fingers [c2]);
                  used [c2] = true;
               }
            }

            var pending = ties [voice] || {}, nextTies = {};
            var absolute = add (barStart, time);
            chord.forEach (function (n) {
               var pitch = 12 * (n.octave + 1) + n.index;
               var note = pending [pitch];
               if (note) {
                  // Continuation of a tied note: extend it.
                  note.beatsFrac = add (note.beatsFrac, beats);
                  ornaments.forEach (function (o) {if (note.ornaments.indexOf (o) === -1) note.ornaments.push (o)});
               }
               else {
                  if (tieIn) warn (lineNumber, 'note "' + token + '" in bar ' + bar + ' ' + voice + ' continues a tie, but no tied note precedes it');
                  note = {
                     section: sections.length - 1, bar: bar, voice: voice,
                     pitch: pitch, name: n.octave + LETTERS [n.index], octave: n.octave,
                     timeFrac: absolute, beatsFrac: beats,
                     finger: n.finger, ornaments: ornaments.slice (), ornamentFingers: tok.ornamentFingers, token: tokens.length - 1
                  };
                  notes.push (note);
               }
               if (tieOut) nextTies [pitch] = note;
            });
            for (var pitch in pending) {
               if (! chord.some (function (n) {return 12 * (n.octave + 1) + n.index === parseInt (pitch)})) {
                  warn (lineNumber, 'tie from ' + pending [pitch].name + ' is not followed by the same pitch in ' + voice);
               }
            }
            ties [voice] = nextTies;
            time = add (time, beats);
         }

         for (var col in fingers) {
            if (! used [col]) warn (lineNumber - 1, 'fingering ' + fingers [col] + ' at column ' + (parseInt (col) + 1) + ' is not above a pitch letter');
         }

         if (section.bpb && num (time) !== section.bpb) {
            warn (lineNumber, 'bar ' + bar + ' ' + voice + ' lasts ' + str (time) + ' beats, expected ' + section.bpb);
         }
      });

      // Layout. Within a bar, notes (and rests) of different voices that start together must have their pitch letters
      // in the same column, and notes in the same column must start together. A note that starts later must be further
      // right, and two notes that overlap on the page must also overlap in time.
      var byBar = {};
      tokens.forEach (function (t) {
         var key = t.section + ' ' + t.bar;
         (byBar [key] = byBar [key] || []).push (t);
      });
      var describe = function (t) {return t.voice + ' "' + t.text + '" (line ' + t.line + ')'};
      for (var key in byBar) {
         var list = byBar [key];
         for (var a = 0; a < list.length; a++) {
            for (var b = a + 1; b < list.length; b++) {
               var x = list [a], y = list [b];
               if (x.voice === y.voice) continue;
               var order = num (x.timeFrac) - num (y.timeFrac), at = 'bar ' + x.bar + ': ' + describe (x) + ' and ' + describe (y);
               var xEnd = add (x.timeFrac, x.beatsFrac), yEnd = add (y.timeFrac, y.beatsFrac);
               var inTime = num (x.timeFrac) < num (yEnd) && num (y.timeFrac) < num (xEnd);
               var onPage = x.from < y.to && y.from < x.to;
               if (order === 0 && x.column !== y.column) warnings.push (at + ' start together but are not aligned');
               else if (order !== 0 && x.column === y.column) warnings.push (at + ' are aligned but do not start together');
               else if (order !== 0 && (order < 0) !== (x.column < y.column)) warnings.push (at + ': the one that starts later is not further right');
               else if (onPage && ! inTime) warnings.push (at + ' overlap on the page but not in time');
            }
         }
      }

      // Times in seconds; sections play one after another.
      var start = 0;
      sections.forEach (function (s, i) {
         if (! s.bpm) warnings.push ('section "' + s.title + '" has no bpm; using 60'), s.bpm = 60;
         if (! s.bpb) warnings.push ('section "' + s.title + '" has no bpb; using 4'),   s.bpb = 4;
         var seconds = 60 / s.bpm;
         var beats = s.bars * s.bpb;
         notes.forEach (function (n) {
            if (n.section !== i) return;
            beats = Math.max (beats, num (add (n.timeFrac, n.beatsFrac)));
         });
         s.start = start;
         s.duration = beats * seconds;
         start += s.duration;
      });

      notes = notes.map (function (n) {
         var s = sections [n.section], seconds = 60 / s.bpm;
         return {
            section: n.section, bar: n.bar, voice: n.voice,
            pitch: n.pitch, name: n.name, octave: n.octave,
            time: num (n.timeFrac), beats: num (n.beatsFrac),
            start: s.start + num (n.timeFrac) * seconds, duration: num (n.beatsFrac) * seconds,
            finger: n.finger, ornaments: n.ornaments, ornamentFingers: n.ornamentFingers, token: n.token
         };
      }).sort (function (a, b) {return a.start - b.start || a.pitch - b.pitch});

      tokens = tokens.map (function (t) {
         var s = sections [t.section], seconds = 60 / s.bpm;
         return {
            section: t.section, bar: t.bar, voice: t.voice,
            time: num (t.timeFrac), beats: num (t.beatsFrac),
            start: s.start + num (t.timeFrac) * seconds, duration: num (t.beatsFrac) * seconds,
            text: t.text, tieIn: t.tieIn, octaveMark: t.octaveMark, letters: t.letters, durationMark: t.durationMark,
            tieOut: t.tieOut, ornaments: t.ornaments, rest: t.rest, octaves: t.octaves, fingers: t.fingers,
            ornamentFingers: t.ornamentFingers, line: t.line, column: t.column
         };
      });

      return {meta: meta, sections: sections, notes: notes, tokens: tokens, warnings: warnings};
   }

   if (typeof module !== 'undefined' && module.exports) {
      module.exports = {parse: parse};
      if (require.main === module) {
         var fs = require ('fs');
         if (! process.argv [2]) {
            console.error ('Usage: node parse.js piece.txt > piece.json');
            process.exit (1);
         }
         var result = parse (fs.readFileSync (process.argv [2], 'utf8'));
         result.warnings.forEach (function (w) {console.error ('warning: ' + w)});
         console.log (JSON.stringify (result, null, 1));
      }
   }
   else window.tnote = {parse: parse};

}) ();
