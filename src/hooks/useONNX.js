import { useState, useRef, useCallback } from "react";
import {
  PITCH_PAD, OCT_PAD, DUR_PAD, POS_PAD,
  PITCH_PHRASE_END, PITCH_REST,
} from "../utils/tokenize.js";
import { DIV_VALUES, DURATION_MAP } from "../utils/quantize.js";

const MODEL_PATH = "/sympulse.onnx";
const N_RUNS     = 6;
const MAX_STEPS  = 80;

function softmax(arr) {
  const max = Math.max(...arr);
  const exps = arr.map(x => Math.exp(x - max));
  const sum  = exps.reduce((a,b) => a+b, 0);
  return exps.map(x => x / sum);
}

function sampleWithTemp(logits, temperature, vocabSize) {
  const slice = Array.from(logits).slice(0, vocabSize);
  if (temperature < 0.01) {
    return slice.indexOf(Math.max(...slice));
  }
  const scaled = slice.map(x => x / temperature);
  const probs  = softmax(scaled);
  const r = Math.random();
  let cum = 0;
  for (let i = 0; i < probs.length; i++) {
    cum += probs[i];
    if (r < cum) return i;
  }
  return probs.length - 1;
}

/**
 * Returns the set of dur_token indices allowed for a given division.
 * Blocks dotted values and anything shorter than the chosen division.
 */
function allowedDurTokens(division) {
  const minBeats = DIV_VALUES[division];
  // Only allow tokens whose beat value >= minBeats AND are non-dotted
  // Non-dotted durations: indices 0(32n),1(16n),3(8n),5(4n),7(2n),9(1n)
  const nonDotted = new Set([0,1,3,5,7,9]);
  return DURATION_MAP
    .map((beats, i) => ({ i, beats }))
    .filter(({ i, beats }) => beats >= minBeats && nonDotted.has(i))
    .map(({ i }) => i);
}

function boostedOctaveSample(logits, temperature, contextTokens, boostFactor = 2.0) {
  const observed = new Set(
    contextTokens.map(t => t.octave).filter(o => o < 8)
  );
  const slice = Array.from(logits).slice(0, 9);
  const boosted = slice.map((v, i) => observed.has(i) ? v + Math.log(boostFactor) : v);
  return sampleWithTemp(boosted, temperature, 9);
}

function sampleWithMask(logits, temperature, vocabSize, allowed) {
  const slice = Array.from(logits).slice(0, vocabSize);
  // Mask: set disallowed to -Infinity
  const masked = slice.map((v, i) => allowed.includes(i) ? v : -Infinity);
  if (temperature < 0.01) {
    return masked.indexOf(Math.max(...masked));
  }
  const scaled = masked.map(x => x / temperature);
  const probs  = softmax(scaled);
  const r = Math.random();
  let cum = 0;
  for (let i = 0; i < probs.length; i++) {
    cum += probs[i];
    if (r < cum) return i;
  }
  return allowed[allowed.length - 1];
}

export function useONNX() {
  const sessionRef = useRef(null);
  const [loading,   setLoading]   = useState(false);
  const [inferring, setInferring] = useState(false);
  const [error,     setError]     = useState(null);

  const loadModel = useCallback(async () => {
    if (sessionRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const ort = await import("onnxruntime-web");
      sessionRef.current = await ort.InferenceSession.create(MODEL_PATH, {
        executionProviders: ["wasm"],
      });
    } catch (e) {
      setError(`Model load failed: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  const infer = useCallback(async ({ contextTokens, instrument, genre, temperature, division = "1/4", source = 1 }) => {
    if (!sessionRef.current) await loadModel();
    if (!sessionRef.current) return null;

    setInferring(true);
    const durAllowed = allowedDurTokens(division);

    try {
      const ort = await import("onnxruntime-web");

      const baseP   = [PITCH_PAD, ...contextTokens.map(t => t.pitch)];
      const baseO   = [OCT_PAD,   ...contextTokens.map(t => t.octave)];
      const baseD   = [DUR_PAD,   ...contextTokens.map(t => t.dur_token)];
      const basePos = [POS_PAD,   ...contextTokens.map(t => t.pos_token)];
      const baseSrc = new Array(baseP.length).fill(source);
      const baseIns = new Array(baseP.length).fill(instrument);
      const baseGen = new Array(baseP.length).fill(genre);

      const noteSuggestions   = [];
      const phraseSuggestions = [];

      for (let run = 0; run < N_RUNS; run++) {
        const infP   = [...baseP];
        const infO   = [...baseO];
        const infD   = [...baseD];
        const infPos = [...basePos];
        const infSrc = [...baseSrc];
        const infIns = [...baseIns];
        const infGen = [...baseGen];

        const generated = [];
        let phraseEnds = 0;

        for (let step = 0; step < MAX_STEPS; step++) {
          const len = infP.length;
          const mk  = (arr) => new ort.Tensor("int64", BigInt64Array.from(arr.map(BigInt)), [1, len]);

          const feeds = {
            pitch_in:      mk(infP),
            octave_in:     mk(infO),
            dur_in:        mk(infD),
            pos_in:        mk(infPos),
            source_in:     mk(infSrc),
            instrument_in: mk(infIns),
            genre_in:      mk(infGen),
          };

          const results = await sessionRef.current.run(feeds);
          const pLogits = results.pitch_out.data;
          const oLogits = results.octave_out.data;
          const dLogits = results.dur_out.data;

          const PVOC = 15, OVOC = 9, DVOC = 11;
          const pSlice = pLogits.slice((len - 1) * PVOC, len * PVOC);
          const oSlice = oLogits.slice((len - 1) * OVOC, len * OVOC);
          const dSlice = dLogits.slice((len - 1) * DVOC, len * DVOC);

          const predP = sampleWithTemp(pSlice, temperature, PVOC);
          const predO = sampleWithTemp(oSlice, temperature, OVOC);
          // Duration restricted to user's division
          const predD = sampleWithMask(dSlice, temperature, DVOC, durAllowed);

          generated.push({ pitch: predP, octave: predO, dur_token: predD });

          // Note suggestion: first real note of each run
          if (noteSuggestions.length < run + 1 && predP < PITCH_REST) {
            noteSuggestions.push({ pitch: predP, octave: predO, dur_token: predD });
          }

          infP.push(predP);
          infO.push(predO);
          infD.push(predD);
          infPos.push((infPos[infPos.length - 1] + predD) % 16);
          infSrc.push(source);
          infIns.push(instrument);
          infGen.push(genre);

          if (predP === PITCH_PHRASE_END) {
            phraseEnds++;
            if (phraseEnds === 1) break;
          }
        }

        phraseSuggestions.push(generated);

        // Fallback note suggestion if run had no real note
        if (noteSuggestions.length < run + 1) {
          const first = generated.find(t => t.pitch < PITCH_REST);
          noteSuggestions.push(first ?? generated[0]);
        }
      }

      return { noteSuggestions, phraseSuggestions };
    } catch (e) {
      setError(`Inference failed: ${e.message}`);
      return null;
    } finally {
      setInferring(false);
    }
  }, [loadModel]);

  return { loadModel, infer, loading, inferring, error };
}
