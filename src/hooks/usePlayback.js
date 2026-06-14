import { useRef, useCallback, useState } from "react";
import { PITCH_NAMES } from "../utils/tokenize.js";
import { durTokenToBeats } from "../utils/quantize.js";

function getSynthOptions(instrument) {
  const presets = {
    0:  { oscillator: { type: "triangle" }, envelope: { attack:0.02, decay:0.3,  sustain:0.4, release:0.8 } },
    3:  { oscillator: { type: "sawtooth" }, envelope: { attack:0.01, decay:0.1,  sustain:0.6, release:0.4 } },
    4:  { oscillator: { type: "sine"     }, envelope: { attack:0.02, decay:0.4,  sustain:0.5, release:0.6 } },
    5:  { oscillator: { type: "triangle" }, envelope: { attack:0.1,  decay:0.2,  sustain:0.7, release:1.0 } },
    7:  { oscillator: { type: "square"   }, envelope: { attack:0.05, decay:0.1,  sustain:0.6, release:0.3 } },
    10: { oscillator: { type: "sawtooth" }, envelope: { attack:0.01, decay:0.2,  sustain:0.5, release:0.4 } },
  };
  return presets[instrument] ?? { oscillator: { type: "sine" }, envelope: { attack:0.02, decay:0.2, sustain:0.5, release:0.5 } };
}

function noteName(pitch, octave) {
  const NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
  return `${NAMES[pitch]}${octave + 1}`;
}

export function usePlayback() {
  const synthRef    = useRef(null);
  const scheduledRef = useRef([]); // { noteId, partEvent }
  const [playing,  setPlaying]  = useState(false);
  const [position, setPosition] = useState(null);

  const ensureSynth = useCallback(async (instrument = 0) => {
    const Tone = await import("tone");
    if (synthRef.current) synthRef.current.dispose();
    synthRef.current = new Tone.PolySynth(Tone.Synth, getSynthOptions(instrument)).toDestination();
  }, []);

  const play = useCallback(async ({ notes, instrument = 0, bpm = 120, startBeat = 0, onPosition, onEnd }) => {
    const Tone = await import("tone");
    await Tone.start();
    await ensureSynth(instrument);

    if (Tone.getTransport().state === "started") {
      Tone.getTransport().stop();
    }
    Tone.getTransport().cancel();
    Tone.getTransport().bpm.value = bpm;
    Tone.getTransport().position  = 0;
    scheduledRef.current = [];

    const beatsToSec = (b) => (b / bpm) * 60;

    // Only play notes that start at or after startBeat
    const playableNotes = notes
      .filter(n => !n.isRest && n.pitch >= 0 && n.pitch < 12 && n.start + n.dur > startBeat)
      .map(n => ({
        ...n,
        // Clip start to startBeat
        effectiveStart: Math.max(n.start, startBeat) - startBeat,
        effectiveDur:   n.start >= startBeat
          ? n.dur
          : n.dur - (startBeat - n.start),
      }));

    if (playableNotes.length === 0) { onEnd?.(); return; }

    setPlaying(true);

    playableNotes.forEach(n => {
      const evId = Tone.getTransport().schedule((time) => {
        synthRef.current?.triggerAttackRelease(
          noteName(n.pitch, n.octave),
          beatsToSec(n.effectiveDur),
          time
        );
      }, beatsToSec(n.effectiveStart));
      scheduledRef.current.push({ noteId: n.id, evId });
    });

    const totalDur = Math.max(...playableNotes.map(n => n.effectiveStart + n.effectiveDur));
    const interval = Tone.getTransport().scheduleRepeat((time) => {
      const pos = Tone.getTransport().seconds / beatsToSec(1) + startBeat;
      onPosition?.(pos);
      if (Tone.getTransport().seconds >= beatsToSec(totalDur)) {
        Tone.getTransport().clear(interval);
        Tone.getTransport().stop();
        setPlaying(false);
        setPosition(null);
        onEnd?.();
      }
    }, "16n");

    Tone.getTransport().start();
  }, [ensureSynth]);

  // Cancel a specific note's scheduled event (called when note is deleted while playing)
  const cancelNote = useCallback(async (noteId) => {
    const Tone = await import("tone");
    const entry = scheduledRef.current.find(e => e.noteId === noteId);
    if (entry) {
      Tone.getTransport().clear(entry.evId);
      scheduledRef.current = scheduledRef.current.filter(e => e.noteId !== noteId);
    }
  }, []);

  const stop = useCallback(async () => {
    const Tone = await import("tone");
    Tone.getTransport().stop();
    Tone.getTransport().cancel();
    scheduledRef.current = [];
    setPlaying(false);
    setPosition(null);
  }, []);

  return { play, stop, cancelNote, playing, position };
}
