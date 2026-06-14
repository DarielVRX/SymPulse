import { useRef, useCallback } from "react";
import { beatsToPx, pxToBeats, BEAT_W } from "../utils/quantize.js";
import { C } from "./theme.js";

const TIMELINE_H = 20;

export function Timeline({ cursorBeat, onCursorChange, totalBeats }) {
  const ref = useRef(null);

  const getBeat = useCallback((e) => {
    if (!ref.current) return 0;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) + ref.current.scrollLeft;
    return Math.max(0, pxToBeats(x));
  }, []);

  const handleMouseDown = useCallback((e) => {
    onCursorChange(getBeat(e));
    const onMove = (me) => onCursorChange(getBeat(me));
    const onUp   = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [getBeat, onCursorChange]);

  const totalW = Math.max(beatsToPx(totalBeats), 800);
  const bars   = Array.from({ length: Math.floor(totalBeats / 4) + 1 }, (_, i) => i);

  return (
    <div
      ref={ref}
      onMouseDown={handleMouseDown}
      style={{
        height: TIMELINE_H,
        overflowX: "hidden",
        overflowY: "hidden",
        background: C.surface,
        borderBottom: `1px solid ${C.border}`,
        position: "relative",
        cursor: "col-resize",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      <div style={{ position: "relative", width: totalW, height: "100%" }}>
        {/* Beat ticks */}
        {Array.from({ length: totalBeats + 1 }, (_, b) => {
          const isMeasure = b % 4 === 0;
          return (
            <div key={b} style={{
              position: "absolute", left: beatsToPx(b), top: isMeasure ? 0 : 8,
              width: 1, height: isMeasure ? TIMELINE_H : TIMELINE_H - 8,
              background: isMeasure ? C.borderHi : C.border,
              pointerEvents: "none",
            }} />
          );
        })}

        {/* Bar numbers */}
        {bars.map(bar => (
          <div key={bar} style={{
            position: "absolute", left: beatsToPx(bar * 4) + 3, top: 2,
            fontSize: 9, color: C.textDim, fontFamily: "monospace",
            pointerEvents: "none",
          }}>{bar + 1}</div>
        ))}

        {/* Cursor line */}
        {cursorBeat !== null && (
          <div style={{
            position: "absolute", left: beatsToPx(cursorBeat), top: 0,
            width: 2, height: "100%",
            background: "#4fc97a",
            pointerEvents: "none",
            zIndex: 5,
          }} />
        )}
      </div>
    </div>
  );
}
