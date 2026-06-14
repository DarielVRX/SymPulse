import { useRef, useCallback } from "react";
import { DIV_VALUES } from "../utils/quantize.js";
import { C } from "./theme.js";

const WHITE_PITCHES  = [0,2,4,5,7,9,11];
const BLACK_PITCHES  = [1,3,null,6,8,10];
const BLACK_OFFSETS  = [0.65,1.65,null,3.65,4.65,5.65];

const VISIBLE_OCTAVES_DESKTOP = [6,5,4,3];
const VISIBLE_OCTAVES_MOBILE  = [5,4,3];

const KEY_W_WHITE = 36;
const KEY_W_BLACK = 22;
const KEY_H_WHITE = 90;
const KEY_H_BLACK = 56;

export function Piano({ mode, division, numDivs, onNoteInput, onRestInput, isMobile, cursorBeat, onCursorAdvance, onPressedKeysChange }) {
  const pressRef    = useRef({});
  const octaves     = isMobile ? VISIBLE_OCTAVES_MOBILE : VISIBLE_OCTAVES_DESKTOP;

  const notifyPressed = useCallback(() => {
    const keys = Object.keys(pressRef.current)
      .filter(k => k !== "rest")
      .map(k => {
        const [p, o] = k.split("_").map(Number);
        return { pitch: p, octave: o };
      });
    onPressedKeysChange?.(keys);
  }, [onPressedKeysChange]);

  const handlePress = useCallback(async (pitch, octave, isRest = false) => {
    const key = isRest ? "rest" : `${pitch}_${octave}`;
    if (pressRef.current[key]) return;
    pressRef.current[key] = { startTime: Date.now() };
    notifyPressed();

    if (!isRest) {
      try {
        const ctx  = new (window.AudioContext || window.webkitAudioContext)();
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 440 * Math.pow(2, (pitch + (octave + 1) * 12 - 69) / 12);
        osc.type = "triangle";
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start();
        Object.assign(pressRef.current[key], { ctx, osc, gain });
      } catch(_) {}
    }
  }, [notifyPressed]);

  const handleRelease = useCallback((pitch, octave, isRest = false) => {
    const key = isRest ? "rest" : `${pitch}_${octave}`;
    const press = pressRef.current[key];
    if (!press) return;

    const heldMs    = Date.now() - press.startTime;
    const heldBeats = (heldMs / 1000) * (120 / 60);

    try {
      press.gain?.gain.setTargetAtTime(0, press.ctx.currentTime, 0.05);
      press.osc?.stop(press.ctx.currentTime + 0.1);
    } catch(_) {}

    delete pressRef.current[key];
    notifyPressed();

    if (mode !== "write") return;

    const divVal      = DIV_VALUES[division];
    const snappedDivs = Math.max(1, Math.round(heldBeats / divVal));
    const dur         = divVal * snappedDivs;
    const start       = cursorBeat ?? 0;

    if (isRest) {
      onRestInput?.({ start, dur });
    } else {
      onNoteInput?.({ pitch, octave, start, dur });
    }
    onCursorAdvance?.(start + dur);
  }, [mode, division, cursorBeat, onNoteInput, onRestInput, onCursorAdvance, notifyPressed]);

  const totalW = octaves.length * 7 * KEY_W_WHITE + KEY_W_WHITE + 10;

  return (
    <div style={{ background:C.bg, borderTop:`1px solid ${C.border}`, overflowX:"auto", flexShrink:0, userSelect:"none" }}>
      <div style={{ position:"relative", width:totalW, height: KEY_H_WHITE + 20 }}>

        {/* White keys */}
        {octaves.flatMap((oct, oi) =>
          WHITE_PITCHES.map((pitch, pi) => {
            const x = (oi * 7 + pi) * KEY_W_WHITE;
            return (
              <div key={`w_${oct}_${pitch}`}
                onMouseDown={() => handlePress(pitch, oct)}
                onMouseUp={() => handleRelease(pitch, oct)}
                onMouseLeave={() => handleRelease(pitch, oct)}
                onTouchStart={e => { e.preventDefault(); handlePress(pitch, oct); }}
                onTouchEnd={e => { e.preventDefault(); handleRelease(pitch, oct); }}
                style={{
                  position:"absolute", left:x, top:0,
                  width: KEY_W_WHITE - 1, height: KEY_H_WHITE,
                  background: "#e8e8ec",
                  border:`1px solid #aaa`, borderRadius:"0 0 4px 4px",
                  cursor:"pointer", boxSizing:"border-box",
                  display:"flex", alignItems:"flex-end", justifyContent:"center",
                  paddingBottom:4, zIndex:1,
                }}
              >
                {pitch === 0 && <span style={{ fontSize:8, color:"#666", fontFamily:"monospace" }}>C{oct}</span>}
              </div>
            );
          })
        )}

        {/* Black keys */}
        {octaves.flatMap((oct, oi) =>
          BLACK_PITCHES.map((pitch, bi) => {
            if (pitch === null || BLACK_OFFSETS[bi] === null) return null;
            const x = (oi * 7 + BLACK_OFFSETS[bi]) * KEY_W_WHITE;
            return (
              <div key={`b_${oct}_${pitch}`}
                onMouseDown={() => handlePress(pitch, oct)}
                onMouseUp={() => handleRelease(pitch, oct)}
                onMouseLeave={() => handleRelease(pitch, oct)}
                onTouchStart={e => { e.preventDefault(); handlePress(pitch, oct); }}
                onTouchEnd={e => { e.preventDefault(); handleRelease(pitch, oct); }}
                style={{
                  position:"absolute", left:x, top:0,
                  width: KEY_W_BLACK, height: KEY_H_BLACK,
                  background: "#1a1a1e", border:`1px solid #000`,
                  borderRadius:"0 0 3px 3px", cursor:"pointer",
                  zIndex:2, boxSizing:"border-box",
                }}
              />
            );
          })
        )}

        {/* REST key */}
        <div
          onMouseDown={() => handlePress(null, null, true)}
          onMouseUp={() => handleRelease(null, null, true)}
          onMouseLeave={() => handleRelease(null, null, true)}
          onTouchStart={e => { e.preventDefault(); handlePress(null, null, true); }}
          onTouchEnd={e => { e.preventDefault(); handleRelease(null, null, true); }}
          style={{
            position:"absolute", left: octaves.length * 7 * KEY_W_WHITE + 4,
            top: KEY_H_WHITE - 44, width: KEY_W_WHITE + 6, height:40,
            background: C.surface, border:`1px dashed ${C.border}`,
            borderRadius:4, cursor:"pointer", zIndex:2,
            display:"flex", alignItems:"center", justifyContent:"center",
          }}
        >
          <span style={{ fontSize:9, color:C.textDim, fontFamily:"monospace" }}>REST</span>
        </div>

        {/* Mode indicator */}
        <div style={{ position:"absolute", bottom:2, left:4, fontSize:9, color: mode==="write" ? C.accent : C.textDim, fontFamily:"monospace", textTransform:"uppercase" }}>
          {mode}
        </div>
      </div>
    </div>
  );
}
