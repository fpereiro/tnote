// d'Arezzo mode: turns the tokens of one bar into ABC notation, to be drawn on staves by abcjs.
//
// Choices made here, since tnote doesn't write them down:
//   - Every black key is written as a sharp; a natural sign is written when a note loses the sharp it had earlier in the bar.
//   - The beat is a quarter note, so a bar of bpb beats is in bpb/4.
//   - Voices of the same hand (R, R1, R2; L1, L2; Up, Lo1, Lo2) share a staff, as does a string's second voice (Vn1b with
//     Vn1). Every other voice has a staff of its own.
//   - Each staff gets the treble (sol), alto (do) or bass (fa) clef by its average pitch in the section: treble from E4 up,
//     bass below G#3, alto in between.
//   - A length that no single note can show is split into tied notes, longest first. Lengths in thirds of a power of two
//     (/3, /6, *2/3...) are written in triplets.
//   - Notes are beamed within a beat; a run of triplets is bracketed in groups of at most nine notes. Ornaments and fingerings are not shown.
//
// layout (piece, sectionIndex) gives the staves and clefs of a section; toAbc (bar, bpb, layout, showMeter) returns {abc, map}: map [startChar] is the token drawn by the element that starts there in abc.

(function () {
   var Q = 960;                          // ticks per beat
   var LETTERS = 'DJRKMFPSBLTZ';
   var NAMES = ['C', '^C', 'D', '^D', 'E', 'F', '^F', 'G', '^G', 'A', '^A', 'B'];

   // Lengths that a single note can show: plain, dotted and double dotted, from a 64th to a double whole note.
   var REP = [];
   for (var k = 15; k <= 8 * Q; k *= 2) [k, k * 3 / 2, k * 7 / 4].forEach (function (x) {if (x % 1 === 0) REP.push (x)});
   REP.sort (function (a, b) {return b - a});

   // A rest is at most a whole rest, a note at most a dotted whole note: abcjs has no signs for longer ones.
   var split = function (ticks, rest) {
      var out = [], most = rest ? 4 * Q : 6 * Q;
      while (ticks > 0) {
         var r = REP.filter (function (x) {return x <= ticks && x <= most}) [0];
         if (! r) {out.push (ticks); break;}     // too short to show: left as it is
         out.push (r);
         ticks -= r;
      }
      return out;
   };

   var gcd = function (a, b) {return b ? gcd (b, a % b) : a};
   var length = function (ticks) {
      var g = gcd (ticks, Q), n = ticks / g, d = Q / g;
      return (n === 1 ? '' : n) + (d === 1 ? '' : '/' + d);
   };

   var staffOf = function (voice, voices) {
      var hand = voice.match (/^(R|L|Up|Lo)\d*$/);
      if (hand) return hand [1];
      if (/b$/.test (voice) && voices.indexOf (voice.slice (0, -1)) !== -1) return voice.slice (0, -1);
      return voice;
   };

   // Treble above E4, bass below G#3, alto (whose middle line is C4) in between.
   var clefFor = function (meanPitch) {return meanPitch >= 64 ? 'treble' : meanPitch < 56 ? 'bass' : 'alto'};

   // For a section: the staff of each voice, the clef of each staff, and the staves in score order.
   var layout = function (piece, sectionIndex) {
      var voices = [];
      piece.tokens.forEach (function (t) {if (t.section === sectionIndex && voices.indexOf (t.voice) === -1) voices.push (t.voice)});
      var staff = {}, order = [], sum = {}, count = {};
      voices.forEach (function (v) {
         var s = staff [v] = staffOf (v, voices);
         if (order.indexOf (s) === -1) order.push (s);
      });
      piece.notes.forEach (function (n) {
         if (n.section !== sectionIndex) return;
         var s = staff [n.voice];
         sum [s] = (sum [s] || 0) + n.pitch;
         count [s] = (count [s] || 0) + 1;
      });
      var clef = {};
      order.forEach (function (s) {clef [s] = count [s] ? clefFor (sum [s] / count [s]) : 'treble'});
      return {staff: staff, clef: clef, order: order, voices: voices};
   };

   var pitchesOf = function (t) {
      var out = [];
      t.letters.split ('').forEach (function (L, i) {
         if (L !== '+' && t.octaves [i] !== null) out.push (12 * (t.octaves [i] + 1) + LETTERS.indexOf (L));
      });
      return out.sort (function (a, b) {return a - b});
   };

   // The ABC name of a pitch, with the accidental it needs given what was written before in the bar.
   var noteName = function (pitch, acc) {
      var name = NAMES [pitch % 12], octave = Math.floor (pitch / 12) - 1, letter = name.slice (-1), sharp = name.length > 1;
      var key = letter + octave, prefix = '';
      if (sharp && acc [key] !== '^') prefix = acc [key] = '^';
      if (! sharp && acc [key] === '^') {prefix = '='; acc [key] = '';}
      var s = octave >= 5 ? letter.toLowerCase () + new Array (octave - 4).join ("'") : letter + new Array (5 - octave).join (',');
      return prefix + s;
   };

   // The pieces of one voice in one bar: each piece is a note or rest as drawn, with its length as written and as played.
   var pieces = function (tokens, barStart) {
      var out = [], cursor = 0;
      tokens.forEach (function (t) {
         var pos = Math.round ((t.time - barStart) * Q), ticks = Math.round (t.beats * Q);
         if (pos > cursor) split (pos - cursor, true).forEach (function (p) {out.push ({token: null, written: p, real: p, hidden: true})});
         cursor = pos + ticks;
         // In a triplet, a note is written 3/2 as long as it lasts.
         var triplet = ticks % 15 !== 0 && (ticks * 3 / 2) % 15 === 0;
         var parts = split (triplet ? ticks * 3 / 2 : ticks, t.rest);
         parts.forEach (function (p, i) {
            out.push ({token: t, written: p, real: triplet ? p * 2 / 3 : p, triplet: triplet, tie: ! t.rest && (i < parts.length - 1 || t.tieOut)});
         });
      });
      return out;
   };

   var toAbc = function (bar, bpb, lay, showMeter) {
      var barStart = (bar.n - 1) * bpb, map = {};
      var byStaff = {};
      bar.voices.forEach (function (v) {(byStaff [lay.staff [v.name]] = byStaff [lay.staff [v.name]] || []).push (v)});
      // Every staff of the section is drawn in every bar, with a bar rest when none of its voices plays.
      var staves = lay.order;
      staves.forEach (function (s) {if (! byStaff [s]) byStaff [s] = [{name: s, tokens: [], silent: true}]});

      var abc = 'X:1\nM:' + (showMeter ? bpb + '/4' : 'none') + '\nL:1/4\n';
      abc += '%%score ' + staves.map (function (s) {return '(' + byStaff [s].map (function (v) {return id (v.name)}).join (' ') + ')'}).join (' ') + '\n';
      abc += 'K:C\n';

      staves.forEach (function (s) {
         var vs = byStaff [s];
         vs.forEach (function (v, vi) {
            var stem = vs.length < 2 ? '' : vi === 0 ? ' stem=up' : vi === vs.length - 1 ? ' stem=down' : '';
            abc += 'V:' + id (v.name) + ' clef=' + lay.clef [s] + stem + '\n';
            if (v.silent) return abc += split (bpb * Q, true).map (function (p) {return 'z' + length (p)}).join (' ') + ' |\n';
            var acc = {}, pos = 0, inRun = 0;
            var list = pieces (v.tokens, barStart);
            list.forEach (function (p, i) {
               // A beat starts a new beam; a run of triplets is bracketed until it fills half a beat (three or more notes) or a beat.
               if (pos % Q === 0 && pos > 0 && ! inRun) abc += ' ';
               if (p.triplet && ! inRun) {
                  var n = 0, real = 0;
                  // abcjs reads one digit for the number of notes.
                  for (var j = i; j < list.length && list [j].triplet && n < 9; j++) {
                     n++; real += list [j].real;
                     if (real % Q === 0 || (real % (Q / 2) === 0 && n >= 3)) break;
                  }
                  abc += '(3:2:' + n;
                  inRun = n;
               }
               var t = p.token, len = length (p.written);
               if (p.hidden) abc += 'x' + len;
               else {
                  map [abc.length] = t;
                  if (t.rest) abc += 'z' + len;
                  else {
                     var names = pitchesOf (t).map (function (x) {return noteName (x, acc)});
                     abc += (names.length > 1 ? '[' + names.join ('') + ']' : names [0]) + len + (p.tie ? '-' : '');
                  }
               }
               pos += p.real;
               if (inRun && --inRun === 0 && pos % (Q / 2) === 0) abc += ' ';
            });
            abc += ' |\n';
         });
      });
      return {abc: abc, map: map};
   };

   // ABC voice ids: letters and digits only.
   var id = function (name) {return 'v' + name.replace (/[^A-Za-z0-9]/g, '')};

   var api = {toAbc: toAbc, layout: layout};
   if (typeof module !== 'undefined') module.exports = api;
   else window.tnote.darezzo = api;
}) ();
