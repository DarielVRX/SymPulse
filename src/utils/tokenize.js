import { beatsToDurToken, durTokenToBeats } from "./quantize.js";

// ─── Vocabulary ───────────────────────────────────────────────────────────────
export const PITCH_NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
export const IS_BLACK    = [false,true,false,true,false,false,true,false,true,false,true,false];

export const PITCH_REST       = 12;
export const PITCH_PHRASE_END = 13;
export const PITCH_PAD        = 14;
export const OCT_PAD          = 8;
export const DUR_PAD          = 10;
export const POS_PAD          = 15;
export const INSTRUMENT_PAD   = 16;
export const GENRE_PAD        = 10;

export const OCTAVES = [7,6,5,4,3,2,1,0];

// All pitch rows top→bottom (for roll rendering)
export const NOTE_ROWS = [];
for (const oct of OCTAVES) {
  for (let p = 11; p >= 0; p--) {
    NOTE_ROWS.push({ pitch: p, octave: oct, label: `${PITCH_NAMES[p]}${oct}` });
  }
}

export function rowIndex(pitch, octave) {
  return NOTE_ROWS.findIndex(r => r.pitch === pitch && r.octave === octave);
}

export const GM_FAMILIES = [
  "Piano","Chromatic Perc.","Organ","Guitar","Bass",
  "Strings","Ensemble / Choir","Brass","Reed","Pipe",
  "Synth Lead","Synth Pad","Synth Effects","Ethnic",
  "Percussive","Sound Effects",
];

export const GENRE_NAMES = [
  "Rock","Pop","Folk","Jazz","Blues",
  "Classical","Hip-Hop","Electronic","Other","Unknown",
];

// Instruments excluded (untrained)
export const EXCLUDED_INSTRUMENTS = [14, 15];

// ─── Tokenization ─────────────────────────────────────────────────────────────
// Note: { id, pitch, octave, start, dur, isRest, confirmed }
// Token: { pitch, octave, dur_token, pos_token }

const REST_THRESHOLD_BEATS = 0.5; // gap ≥ this → insert REST
const PHRASE_END_THRESHOLD  = 2.0; // gap ≥ this → insert PHRASE_END after REST

/**
 * Convert an ordered array of notes (single layer, sorted by start)
 * into a flat token sequence including REST and PHRASE_END tokens.
 * Returns array of { pitch, octave, dur_token, pos_token }
 */
export function notesToTokens(notes) {
  const sorted = [...notes].filter(n => n.confirmed).sort((a,b) => a.start - b.start);
  const tokens = [];
  let cursor = 0;

  for (const note of sorted) {
    const gap = note.start - cursor;

    if (gap >= REST_THRESHOLD_BEATS) {
      const gapDur = beatsToDurToken(gap);
      tokens.push({ pitch: PITCH_REST, octave: OCT_PAD, dur_token: gapDur, pos_token: posToken(cursor) });
      if (gap >= PHRASE_END_THRESHOLD) {
        tokens.push({ pitch: PITCH_PHRASE_END, octave: OCT_PAD, dur_token: DUR_PAD, pos_token: posToken(cursor) });
      }
    }

    if (note.isRest) {
      tokens.push({ pitch: PITCH_REST, octave: OCT_PAD, dur_token: beatsToDurToken(note.dur), pos_token: posToken(note.start) });
    } else {
      tokens.push({ pitch: note.pitch, octave: note.octave, dur_token: beatsToDurToken(note.dur), pos_token: posToken(note.start) });
    }

    cursor = note.start + note.dur;
  }

  return tokens;
}

/**
 * Extract last N complete phrases from token sequence.
 * A phrase ends at PITCH_PHRASE_END.
 */
export function extractContextPhrases(tokens, n = 4) {
  const phrases = [];
  let current = [];
  for (const tok of tokens) {
    current.push(tok);
    if (tok.pitch === PITCH_PHRASE_END) {
      phrases.push(current);
      current = [];
    }
  }
  return phrases.slice(-n).flat();
}

/**
 * Convert a generated token sequence back to notes for roll display.
 * startBeat: where the generated sequence begins.
 */
export function tokensToNotes(tokens, startBeat = 0) {
  const notes = [];
  let cursor = startBeat;
  for (const tok of tokens) {
    if (tok.pitch === PITCH_PHRASE_END || tok.pitch === PITCH_PAD) continue;
    const dur = durTokenToBeats(tok.dur_token);
    if (tok.pitch === PITCH_REST) {
      cursor += dur;
      continue;
    }
    notes.push({
      id: `gen_${Math.random().toString(36).slice(2)}`,
      pitch: tok.pitch,
      octave: tok.octave,
      start: cursor,
      dur,
      confirmed: false,
      isRest: false,
    });
    cursor += dur;
  }
  return notes;
}

function posToken(beat) {
  // position within bar (0-15), each unit = 1/4 beat
  return Math.floor((beat % 4) * 4) % 16;
}
