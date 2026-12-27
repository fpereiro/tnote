// mid2tnote: converts Standard MIDI Files into tnote v3, one section per file.
//
// Usage: node mid2tnote.js [options] file.mid[=Section title] [file2.mid[=Title] ...] > piece.txt
//
// Options:
//   --author NAME          author line
//   --title TITLE          title line
//   --transcription TEXT   transcription line
//   --source TEXT          source line
//   --bpb N                beats per bar (default 4)
//   --sub N                grid subdivisions per beat (default 4: sixteenths; 2: eighths; 3 or 6 for triplets)
//   --period TICKS         beat length in ticks, instead of estimating it (applies to all files)
//   --no-swing             do not correct for swing
//   --quantized            the MIDI is already on its own tick grid: use its tempo and beats, no beat tracking
//   --drums                keep the drum channel (10) as pitched notes (off by default)
//
// Live-played MIDI often has no relation to its tick grid. By default the beat is recovered from the music:
//
// 1. Tempo: autocorrelation of note onsets (drums weighted up) picks the beat length, preferring 90-180 bpm.
// 2. Beats: a dynamic-programming beat tracker (Ellis 2007) follows the player's drift.
// 3. Swing: the median position of off-beat eighths is measured, and each beat is warped so it lands on 1/2.
// 4. Quantize: onsets and ends snap to the grid; grace notes that collide with a longer note are dropped.
// 5. Voices: one per track and instrument (General MIDI program). Notes with the same start and ends within one
//    grid unit become chords; legato overlaps of one unit are trimmed; remaining polyphony goes to extra voices
//    (suffixes a, b...), and voices with only a few notes are folded back into a sibling.
// 6. Bars: downbeats are placed where low notes and kick drums fall most; a pickup is padded with rests.
// 7. Output: octave and duration are written on the first note of each voice in each bar (the duration only when
//    it is not one beat), then only when they change; pitch letters of notes that start together are aligned in the
//    same column.
//
// The result parses with parse.js; check its warnings, and listen to it, before trusting it.

(function () {

   var LETTERS = 'DJRKMFPSBLTZ';
   var GM = {
      0: 'Pno', 1: 'Pno', 2: 'Pno', 3: 'Pno', 4: 'EPno', 5: 'EPno', 6: 'Hpsd', 7: 'Clav', 11: 'Vib', 12: 'Mrmb', 13: 'Xyl',
      16: 'Org', 17: 'Org', 18: 'Org', 19: 'Org', 20: 'Org', 21: 'Acc', 22: 'Hca', 24: 'Gtr', 25: 'Gtr', 26: 'Gtr', 27: 'Gtr',
      28: 'Gtr', 29: 'Gtr', 30: 'Gtr', 32: 'Bass', 33: 'Bass', 34: 'Bass', 35: 'Bass', 36: 'Bass', 37: 'Bass', 38: 'Bass',
      39: 'Bass', 40: 'Vn', 41: 'Va', 42: 'Vc', 43: 'Cb', 45: 'Pizz', 46: 'Hp', 47: 'Timp', 48: 'Str', 49: 'Str', 52: 'Choir',
      56: 'Tpt', 57: 'Tbn', 58: 'Tuba', 59: 'Tpt', 60: 'Hn', 61: 'Brass', 64: 'Sax', 65: 'Sax', 66: 'Sax', 67: 'Sax',
      68: 'Ob', 69: 'Eh', 70: 'Bsn', 71: 'Cl', 72: 'Picc', 73: 'Fl', 74: 'Rec', 75: 'Pan', 76: 'Jug', 77: 'Shaku', 78: 'Whis', 79: 'Ocar'
   };

   var gcd = function (a, b) {return b ? gcd (b, a % b) : a};
   var median = function (a) {var s = a.slice ().sort (function (x, y) {return x - y}); return s [s.length >> 1]};

   // *** MIDI READING ***

   // Returns {division, tempo (bpm of the first tempo event, default 120), notes: [{track, ch, pitch, vel, prog, on, off}]}
   var readMidi = function (b) {
      var p = 0;
      var u32 = function () {return (b [p++] << 24 | b [p++] << 16 | b [p++] << 8 | b [p++]) >>> 0};
      var u16 = function () {return b [p++] << 8 | b [p++]};
      var vlq = function () {var v = 0, c; do {c = b [p++]; v = (v << 7) | (c & 0x7f)} while (c & 0x80); return v};
      if (String.fromCharCode (b [0], b [1], b [2], b [3]) !== 'MThd') throw new Error ('not a MIDI file');
      p = 4;
      var headerLength = u32 (), format = u16 (), ntracks = u16 (), division = u16 ();
      if (division & 0x8000) throw new Error ('SMPTE time division is not supported');
      p = 8 + headerLength;
      var notes = [], tempo = null;
      for (var t = 0; t < ntracks; t++) {
         while (p < b.length && String.fromCharCode (b [p], b [p + 1], b [p + 2], b [p + 3]) !== 'MTrk') p++;
         if (p >= b.length) break;
         p += 4;
         var end = u32 () + p, tick = 0, status = 0, open = {}, prog = {};
         while (p < end) {
            tick += vlq ();
            var s = b [p];
            if (s & 0x80) {p++; status = s} else s = status;
            if (s === 0xff) {
               var meta = b [p++], length = vlq ();
               if (meta === 0x51 && tempo === null) tempo = 60e6 / (b [p] << 16 | b [p + 1] << 8 | b [p + 2]);
               p += length;
               continue;
            }
            if (s === 0xf0 || s === 0xf7) {p += vlq (); continue}
            var type = s >> 4, ch = s & 15;
            if (type === 0xc) {prog [ch] = b [p++]; continue}
            if (type === 0xd) {p++; continue}
            var a = b [p++], v = b [p++], key = ch + ':' + a;
            if (type === 9 && v > 0) (open [key] = open [key] || []).push ({track: t, ch: ch, pitch: a, vel: v, prog: prog [ch] || 0, on: tick});
            else if ((type === 8 || type === 9) && open [key] && open [key].length) {
               var n = open [key].shift ();
               n.off = tick;
               notes.push (n);
            }
         }
         p = end;
      }
      notes.sort (function (x, y) {return x.on - y.on || x.pitch - y.pitch});
      return {division: division, tempo: tempo || 120, notes: notes};
   }

   // *** BEATS ***

   var onsetEnvelope = function (notes, bin, drumWeight) {
      var last = Math.max.apply (null, notes.map (function (n) {return n.off}));
      var N = Math.ceil (last / bin) + 2, env = new Float64Array (N);
      notes.forEach (function (n) {env [Math.round (n.on / bin)] += n.vel / 127 * (n.ch === 9 ? drumWeight : 1)});
      return env;
   }

   // Beat length in ticks, by autocorrelation of onsets; picks the best lag between 90 and 180 bpm.
   var estimatePeriod = function (midi) {
      var bin = 4, env = onsetEnvelope (midi.notes, bin, 1.5), sm = new Float64Array (env.length);
      for (var i = 0; i < env.length; i++) sm [i] = (env [i - 1] || 0) * 0.5 + env [i] + (env [i + 1] || 0) * 0.5;
      var tickSec = 60 / (midi.tempo * midi.division), best = null;
      for (var lag = Math.ceil (60 / 180 / tickSec / bin); lag <= Math.floor (60 / 90 / tickSec / bin); lag++) {
         var s = 0;
         for (var j = 0; j + lag < sm.length; j++) s += sm [j] * sm [j + lag];
         s /= sm.length - lag;
         if (! best || s > best.score) best = {lag: lag, score: s};
      }
      return best.lag * bin;
   }

   // Ellis-style dynamic programming beat tracker over the onset envelope. Returns beat ticks.
   var trackBeats = function (notes, period, alpha) {
      var B = 2, O = onsetEnvelope (notes, B, 1.5), N = O.length, sm = new Float64Array (N);
      for (var i = 0; i < N; i++) for (var d = -3; d <= 3; d++) if (O [i + d]) sm [i] += O [i + d] * Math.exp (- d * d / 4);
      var tau = period / B, C = new Float64Array (N), P = new Int32Array (N).fill (-1);
      for (var t = 0; t < N; t++) {
         var best = -Infinity, bp = -1;
         for (var p = Math.max (0, Math.round (t - 2 * tau)); p <= t - Math.round (tau / 2); p++) {
            var v = C [p] - alpha * Math.pow (Math.log ((t - p) / tau), 2);
            if (v > best) best = v, bp = p;
         }
         C [t] = sm [t] + (bp >= 0 ? best : 0);
         P [t] = bp >= 0 && best > 0 ? bp : -1;
      }
      var end = N - 1, bv = -Infinity;
      for (var u = Math.max (0, N - Math.round (2 * tau)); u < N; u++) if (C [u] > bv) bv = C [u], end = u;
      var beats = [];
      for (var k = end; k >= 0; k = P [k]) beats.unshift (k * B);
      return beats;
   }

   // Maps ticks to fractional beats, extrapolating before the first and after the last tracked beat.
   var beatMap = function (beats) {
      var period = median (beats.slice (1).map (function (b, i) {return b - beats [i]}));
      var position = function (t) {
         if (t < beats [0]) return (t - beats [0]) / period;
         var lo = 0, hi = beats.length - 1;
         if (t >= beats [hi]) return hi + (t - beats [hi]) / period;
         while (hi - lo > 1) {var m = (lo + hi) >> 1; if (beats [m] <= t) lo = m; else hi = m}
         return lo + (t - beats [lo]) / (beats [lo + 1] - beats [lo]);
      }
      return {period: period, position: position};
   }

   // *** CONVERSION ***

   // Returns {voices: [{name, items: [{s, e, pitches}]}], bars, bpm, swing, dropped, notes} with s and e in grid units.
   var convert = function (buffer, opts) {
      opts = opts || {};
      var SUB = opts.sub || 4, BPB = opts.bpb || 4, TOL = 1;
      var midi = readMidi (buffer), tickSec = 60 / (midi.tempo * midi.division);
      var notes = midi.notes.filter (function (n) {return opts.drums || n.ch !== 9});
      if (! notes.length) throw new Error ('no notes');

      var map;
      if (opts.quantized) map = {period: midi.division, position: function (t) {return t / midi.division}};
      else {
         var beats = trackBeats (midi.notes, opts.period || estimatePeriod (midi), 100);
         if (beats.length < 4) throw new Error ('could not find a beat');
         map = beatMap (beats);
      }

      // Swing: where off-beat eighths land, warped onto 1/2.
      var offbeats = notes.map (function (n) {var b = map.position (n.on); return b - Math.floor (b)}).filter (function (f) {return f > 0.38 && f < 0.72});
      var swing = opts.swing === false || opts.quantized || offbeats.length < 8 ? 0.5 : median (offbeats);
      var warp = function (b) {
         var k = Math.floor (b), f = b - k;
         return k + (f < swing ? f * 0.5 / swing : 0.5 + (f - swing) * 0.5 / (1 - swing));
      }
      var q = function (b) {return Math.round (warp (b) * SUB)};

      var ns = notes.map (function (n) {
         var s = q (map.position (n.on)), e = q (map.position (n.off));
         return {track: n.track, ch: n.ch, prog: n.prog, pitch: n.pitch, s: s, e: e > s ? e : s + 1, raw: map.position (n.off) - map.position (n.on)};
      });

      // Duplicates merge; grace notes (very short, colliding with a longer neighbour) are dropped.
      var dropped = 0;
      ns.sort (function (a, b) {return a.track - b.track || a.s - b.s || a.pitch - b.pitch});
      ns = ns.filter (function (n, i) {
         for (var j = 0; j < i; j++) {
            var m = ns [j];
            if (m.track === n.track && m.pitch === n.pitch && m.s === n.s) {m.e = Math.max (m.e, n.e); dropped++; return false}
         }
         if (n.raw < 0.2 && ns.some (function (m) {return m !== n && m.track === n.track && m.s === n.s && m.raw >= 0.2 && Math.abs (m.pitch - n.pitch) <= 2})) {dropped++; return false}
         return true;
      });
      // The same pitch overlapping itself in one track: cut the earlier note.
      ns.forEach (function (n) {
         ns.forEach (function (m) {if (m !== n && m.track === n.track && m.pitch === n.pitch && m.s > n.s && m.s < n.e) n.e = m.s});
      });

      // Bars: the downbeat phase (0 to BPB - 1 beats) where low notes and kick drums land most.
      var phase = 0;
      if (! opts.quantized) {
         var weight = new Array (BPB).fill (0);
         midi.notes.forEach (function (n) {
            if (! ((n.ch === 9 && (n.pitch === 35 || n.pitch === 36)) || (n.ch !== 9 && n.pitch < 48))) return;
            var b = warp (map.position (n.on)), k = Math.round (b);
            if (Math.abs (b - k) < 0.15) weight [((k % BPB) + BPB) % BPB] += n.ch === 9 ? 2 : 1;
         });
         phase = weight.indexOf (Math.max.apply (null, weight));
      }
      var barLen = BPB * SUB;
      var minS = Math.min.apply (null, ns.map (function (n) {return n.s}));
      var shift = - phase * SUB;
      shift += Math.ceil (- Math.min (0, minS + shift) / barLen) * barLen;   // a pickup goes in bar 1, padded with rests
      ns.forEach (function (n) {n.s += shift; n.e += shift});

      // Chords: same track, instrument and start, ends within TOL units (longest end wins).
      var groups = [];
      ns.slice ().sort (function (a, b) {return a.track - b.track || a.s - b.s || b.e - a.e}).forEach (function (n) {
         var near = groups.filter (function (g) {return g.track === n.track && g.prog === n.prog && g.s === n.s && Math.abs (g.e - n.e) <= TOL && g.pitches.indexOf (n.pitch) === -1}) [0];
         if (near) near.pitches.push (n.pitch), near.e = Math.max (near.e, n.e);
         else groups.push ({track: n.track, prog: n.ch === 9 ? 'drums' : n.prog, s: n.s, e: n.e, pitches: [n.pitch]});
      });

      // Lanes: polyphony left over within one track and instrument.
      var lanesBy = {};
      groups.sort (function (a, b) {
         return a.s - b.s || (b.e - b.s) - (a.e - a.s) || Math.min.apply (null, b.pitches) - Math.min.apply (null, a.pitches);
      }).forEach (function (g) {
         var key = (g.prog === 'drums' ? 'Drum' : GM [g.prog] || 'P' + g.prog) + g.track;
         var lanes = lanesBy [key] = lanesBy [key] || [];
         var lane = lanes.filter (function (l) {return l.end <= g.s}) [0];
         // Legato overlap: trim the previous note when it overlaps by at most TOL and stays at least one unit long.
         if (! lane) lane = lanes.filter (function (l) {var last = l.items [l.items.length - 1]; return l.end - g.s <= TOL && g.s - last.s >= 1}) [0];
         if (lane && lane.end > g.s) lane.items [lane.items.length - 1].e = g.s;
         if (! lane) lanes.push (lane = {end: 0, items: []});
         lane.items.push (g);
         lane.end = g.e;
      });

      // Lanes with only a few notes are overlap artifacts: fold them into a sibling, trimming where needed.
      Object.keys (lanesBy).forEach (function (key) {
         var lanes = lanesBy [key];
         for (var i = lanes.length - 1; i >= 1; i--) {
            if (lanes [i].items.length > 5) continue;
            lanes [i].items = lanes [i].items.filter (function (g) {
               for (var j = 0; j < i; j++) {
                  var l = lanes [j];
                  var prev = l.items.filter (function (h) {return h.s <= g.s}).pop ();
                  var next = l.items.filter (function (h) {return h.s > g.s}) [0];
                  if (prev && prev.s === g.s) continue;
                  if (next && next.s - g.s < 1) continue;
                  if (prev && prev.e > g.s) prev.e = g.s;
                  if (next && g.e > next.s) g.e = next.s;
                  l.items.push (g);
                  l.items.sort (function (a, b) {return a.s - b.s});
                  return false;
               }
               return true;
            });
         }
         lanesBy [key] = lanes.filter (function (l) {return l.items.length});
      });

      var voices = [];
      Object.keys (lanesBy).sort (function (a, b) {
         return parseInt (a.replace (/\D/g, '')) - parseInt (b.replace (/\D/g, '')) || a.localeCompare (b);
      }).forEach (function (key) {
         lanesBy [key].forEach (function (l, i) {
            voices.push ({name: key + (lanesBy [key].length > 1 ? 'abcdefghijklmnopqrstuvwxyz' [i] : ''), items: l.items});
         });
      });
      // Highest voices first, as in a score.
      voices.forEach (function (v) {
         v.mean = v.items.reduce (function (a, g) {return a + g.pitches.reduce (function (x, y) {return x + y}, 0) / g.pitches.length}, 0) / v.items.length;
      });
      voices.sort (function (a, b) {return b.mean - a.mean});

      var total = Math.max.apply (null, ns.map (function (n) {return n.e}));
      return {
         voices: voices, bars: Math.ceil (total / barLen), barLen: barLen, sub: SUB, bpb: BPB,
         bpm: Math.round (60 / (map.period * tickSec)), swing: swing, dropped: dropped, notes: ns.length
      };
   }

   // *** OUTPUT ***

   // Lines of one section's bars, with the pitch letters of notes that start together in the same column.
   var render = function (c) {
      var durationMark = function (u) {
         var g = gcd (u, c.sub), n = u / g, d = c.sub / g;
         return d === 1 ? '*' + n : n === 1 ? '/' + d : '*' + n + '/' + d;
      }
      // A chord's octave is that of its lowest note; each letter not higher than the previous goes up an octave,
      // and each + adds one more.
      var chord = function (pitches) {
         pitches = pitches.filter (function (p, i) {return pitches.indexOf (p) === i}).sort (function (a, b) {return a - b});
         var octave = function (p) {return Math.floor (p / 12) - 1};
         var o = octave (pitches [0]), previous = pitches [0] % 12, letters = LETTERS [previous];
         for (var i = 1; i < pitches.length; i++) {
            var index = pitches [i] % 12, implied = o + (index <= previous ? 1 : 0);
            letters += new Array (octave (pitches [i]) - implied + 1).join ('+') + LETTERS [index];
            o = octave (pitches [i]), previous = index;
         }
         return {octave: octave (pitches [0]), letters: letters};
      }
      var nameWidth = Math.max.apply (null, c.voices.map (function (v) {return v.name.length}));
      var lines = [];
      for (var b = 0; b < c.bars; b++) {
         var b0 = b * c.barLen, b1 = b0 + c.barLen, rows = [];
         c.voices.forEach (function (v) {
            var items = v.items.filter (function (g) {return g.e > b0 && g.s < b1});
            if (! items.length) return;
            var tokens = [], t = b0;
            items.forEach (function (g) {
               var s = Math.max (g.s, b0), e = Math.min (g.e, b1);
               if (s > t) tokens.push ({at: t, rest: true, u: s - t});
               tokens.push ({at: s, g: g, u: e - s, tieIn: g.s < b0, tieOut: g.e > b1});
               t = e;
            });
            if (t < b1) tokens.push ({at: t, rest: true, u: b1 - t});
            var lastOctave = null, lastDuration = null;
            tokens.forEach (function (k, i) {
               var d = durationMark (k.u), dm = i === 0 ? (d === '*1' ? '' : d) : d !== lastDuration ? d : '';
               lastDuration = d;
               if (k.rest) return k.pre = '', k.post = 'O' + dm;
               var ch = chord (k.g.pitches);
               var om = lastOctave === null || ch.octave !== lastOctave ? String (ch.octave) : '';
               lastOctave = ch.octave;
               k.pre  = (k.tieIn ? '_' : '') + om;
               k.post = ch.letters + dm + (k.tieOut ? '_' : '');
            });
            rows.push ({name: v.name, tokens: tokens});
         });
         var onsets = [];
         rows.forEach (function (r) {r.tokens.forEach (function (k) {if (onsets.indexOf (k.at) === -1) onsets.push (k.at)})});
         onsets.sort (function (x, y) {return x - y});
         var cursor = 0, letterColumn = {};
         onsets.forEach (function (o) {
            var here = [];
            rows.forEach (function (r) {r.tokens.forEach (function (k) {if (k.at === o) here.push (k)})});
            var pre  = Math.max.apply (null, here.map (function (k) {return k.pre.length}));
            var post = Math.max.apply (null, here.map (function (k) {return k.post.length}));
            letterColumn [o] = cursor + pre;
            cursor = letterColumn [o] + post + 1;
         });
         rows.forEach (function (r) {
            var s = '';
            r.tokens.forEach (function (k) {
               var column = letterColumn [k.at] - k.pre.length;
               s += new Array (Math.max (s.length ? 1 : 0, column - s.length) + 1).join (' ') + k.pre + k.post;
            });
            var name = r.name + new Array (nameWidth - r.name.length + 1).join (' ');
            lines.push (('   ' + (b + 1)).slice (-3) + ' ' + name + '  ' + s);
         });
         lines.push ('');
      }
      return lines;
   }

   // sections: [{title, buffer}]; opts as in convert, plus author, title, transcription, source.
   // Returns {text, sections: [summary of each convert]}.
   var mid2tnote = function (sections, opts) {
      opts = opts || {};
      var pad = function (key) {return (key + '               ').slice (0, 15)};
      var lines = [];
      ['author', 'title', 'version', 'transcription', 'source'].forEach (function (key) {
         var value = key === 'version' ? (opts.version || new Date ().toISOString ().slice (0, 10).replace (/-/g, '')) : opts [key];
         if (value) lines.push (pad (key) + value);
      });
      lines.push ('');
      var summaries = sections.map (function (section) {
         var c = convert (section.buffer, opts);
         lines.push (pad ('section_title') + section.title, pad ('bpm') + c.bpm, pad ('bpb') + c.bpb, '');
         lines.push.apply (lines, render (c));
         return {title: section.title, bpm: c.bpm, bars: c.bars, notes: c.notes, dropped: c.dropped, swing: c.swing, voices: c.voices.map (function (v) {return v.name})};
      });
      return {text: lines.join ('\n'), sections: summaries};
   }

   if (typeof module !== 'undefined' && module.exports) {
      module.exports = {mid2tnote: mid2tnote, convert: convert, render: render, readMidi: readMidi};
      if (require.main === module) {
         var fs = require ('fs'), path = require ('path');
         var args = process.argv.slice (2), opts = {}, sections = [];
         var numeric = {'--bpb': 'bpb', '--sub': 'sub', '--period': 'period'};
         var text = {'--author': 'author', '--title': 'title', '--transcription': 'transcription', '--source': 'source', '--version': 'version'};
         for (var i = 0; i < args.length; i++) {
            var a = args [i];
            if (numeric [a])          opts [numeric [a]] = parseFloat (args [++i]);
            else if (text [a])        opts [text [a]] = args [++i];
            else if (a === '--no-swing')  opts.swing = false;
            else if (a === '--quantized') opts.quantized = true;
            else if (a === '--drums')     opts.drums = true;
            else if (a [0] === '-') {console.error ('Unknown option ' + a); process.exit (1)}
            else {
               var eq = a.indexOf ('='), file = eq === -1 ? a : a.slice (0, eq);
               sections.push ({title: eq === -1 ? path.basename (file).replace (/\.midi?$/i, '') : a.slice (eq + 1), buffer: fs.readFileSync (file)});
            }
         }
         if (! sections.length) {
            console.error ('Usage: node mid2tnote.js [--author A] [--title T] [--sub 4] [--bpb 4] file.mid[=Section title] ... > piece.txt');
            process.exit (1);
         }
         var result = mid2tnote (sections, opts);
         result.sections.forEach (function (s) {
            console.error (s.title + ': ' + s.bpm + ' bpm, ' + s.bars + ' bars, ' + s.notes + ' notes (' + s.dropped + ' dropped), swing ' + s.swing.toFixed (2) + ', voices ' + s.voices.join (' '));
         });
         process.stdout.write (result.text);
      }
   }
   else window.mid2tnote = {mid2tnote: mid2tnote, convert: convert, render: render, readMidi: readMidi};

}) ();
