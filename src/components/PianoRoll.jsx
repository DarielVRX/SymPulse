import { useRef, useCallback, useState, useEffect } from "react";
import { NOTE_ROWS, IS_BLACK, PITCH_NAMES, rowIndex } from "../utils/tokenize.js";
import { beatsToPx, pxToBeats, snapToDiv, DIV_VALUES, ROW_H } from "../utils/quantize.js";
import { C } from "./theme.js";

const TOTAL_BEATS = 32;
const CURSOR_COLOR = "#4fc97a";

function NoteBlock({ note, layerColor, selected, ghost, ghostType, onClick, onDragStart, onRightClick }) {
  const ri = rowIndex(note.pitch, note.octave);
  if (ri < 0) return null;
  const top  = ri * ROW_H;
  const left = beatsToPx(note.start);
  const w    = Math.max(beatsToPx(note.dur) - 2, 6);

  let bg     = layerColor ?? C.noteConf;
  let border = `1px solid rgba(255,255,255,0.12)`;
  if (ghost && ghostType === "phrase") { bg = C.noteGhostF; border = `1px dashed ${C.accentPur}`; }
  else if (ghost)                      { bg = C.noteGhostU; border = `1px dashed ${C.accent}`; }
  if (selected)                        { bg = C.noteSel;    border = `1px solid #a0d0ff`; }

  return (
    <div
      onClick={e => { e.stopPropagation(); onClick?.(note); }}
      onMouseDown={e => { if (!ghost) { e.stopPropagation(); onDragStart?.(e, note); } }}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onRightClick?.(note); }}
      style={{
        position:"absolute", top, left,
        width: w, height: ROW_H - 2,
        background: bg, border, borderRadius: 3,
        cursor: ghost ? "default" : "pointer",
        boxSizing:"border-box",
        display:"flex", alignItems:"center", paddingLeft:3,
        overflow:"hidden", userSelect:"none",
        opacity: ghost ? 0.85 : 1,
        zIndex: ghost ? 1 : selected ? 3 : 2,
      }}
    >
      {!ghost && w > 20 && (
        <span style={{ fontSize:9, color:"rgba(255,255,255,0.65)", fontFamily:"monospace", pointerEvents:"none" }}>
          {PITCH_NAMES[note.pitch]}{note.octave}
        </span>
      )}
    </div>
  );
}

function EditPopup({ note, division, onConfirm, onDelete, onClose }) {
  const [val, setVal] = useState("");
  const ri   = rowIndex(note.pitch, note.octave);
  const top  = Math.max(0, ri * ROW_H - 40);
  const left = beatsToPx(note.start);
  const currentDivs = Math.round(note.dur / DIV_VALUES[division]) || 1;

  return (
    <div onClick={e => e.stopPropagation()} style={{
      position:"absolute", top, left,
      background: C.surface, border:`1px solid ${C.borderHi}`,
      borderRadius:6, padding:"4px 8px",
      display:"flex", alignItems:"center", gap:6,
      zIndex:20, boxShadow:"0 4px 16px rgba(0,0,0,0.6)",
    }}>
      <input autoFocus value={val}
        onChange={e => setVal(e.target.value.replace(/[^0-9]/g,""))}
        onKeyDown={e => {
          if (e.key === "Enter" && val) onConfirm(parseInt(val));
          if (e.key === "Escape") onClose();
        }}
        placeholder={String(currentDivs)}
        style={{ width:36, background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.text, fontSize:11, padding:"2px 4px", fontFamily:"monospace", outline:"none" }}
      />
      <span style={{ fontSize:10, color:C.textDim }}>{division}</span>
      <button onClick={() => onDelete(note.id)} style={{ background:"none", border:"none", color:C.danger, cursor:"pointer", fontSize:14, lineHeight:1 }}>×</button>
    </div>
  );
}

export function PianoRoll({
  layers, activeLayerId, division, numDivs,
  mode, onNotesChange, onNoteDelete,
  ghostNote, ghostPhrase, showPhrase, onTogglePhrase,
  playheadBeat, cursorBeat,
  onPlayReal, onPlaySuggestion, hasSuggestion, playing,
  pressedKeys, layerColor,
  totalBeats,
}) {
  const rollRef   = useRef(null);
  const labelsRef = useRef(null);
  const dragRef   = useRef(null);
  const [selected, setSelected] = useState(null);
  const [editing,  setEditing]  = useState(null);

  const activeLayer = layers.find(l => l.id === activeLayerId);
  const activeNotes = activeLayer?.notes ?? [];

  // Sync label scroll to roll
  useEffect(() => {
    const roll   = rollRef.current;
    const labels = labelsRef.current;
    if (!roll || !labels) return;
    const onScroll = () => { labels.scrollTop = roll.scrollTop; };
    roll.addEventListener("scroll", onScroll);
    return () => roll.removeEventListener("scroll", onScroll);
  }, []);

  const overlaps = useCallback((start, dur, excludeId = null) => {
    const end = start + dur - 0.001;
    return activeNotes.some(n => {
      if (n.id === excludeId) return false;
      return start < n.start + n.dur && end > n.start;
    });
  }, [activeNotes]);

  const handleRollClick = useCallback((e) => {
    if (editing) { setEditing(null); setSelected(null); return; }
    if (mode !== "write") return;
    if (!rollRef.current) return;
    const rect  = rollRef.current.getBoundingClientRect();
    const x     = e.clientX - rect.left + rollRef.current.scrollLeft;
    const y     = e.clientY - rect.top  + rollRef.current.scrollTop;
    const beat  = snapToDiv(pxToBeats(x), division);
    const ri    = Math.floor(y / ROW_H);
    if (ri < 0 || ri >= NOTE_ROWS.length) return;
    const { pitch, octave } = NOTE_ROWS[ri];
    const dur = DIV_VALUES[division] * numDivs;
    if (overlaps(beat, dur)) return;
    onNotesChange(activeLayerId, [...activeNotes, { id: Date.now(), pitch, octave, start: beat, dur, confirmed: true, isRest: false }]);
    setSelected(null);
  }, [mode, division, numDivs, activeNotes, activeLayerId, editing, onNotesChange, overlaps]);

  const handleRightClick = useCallback((note) => {
    if (note.layerId !== activeLayerId) return;
    onNoteDelete(activeLayerId, note.id);
    setEditing(null); setSelected(null);
  }, [activeLayerId, onNoteDelete]);

  const handleNoteClick = useCallback((note) => {
    if (note.layerId !== activeLayerId) return;
    if (selected === note.id) { setEditing(note); }
    else { setSelected(note.id); setEditing(null); }
  }, [selected, activeLayerId]);

  const handleDragStart = useCallback((e, note) => {
    if (note.layerId !== activeLayerId) return;
    dragRef.current = { noteId: note.id, startX: e.clientX, origStart: note.start };
    const onMove = (me) => {
      const newStart = Math.max(0, snapToDiv(dragRef.current.origStart + pxToBeats(me.clientX - dragRef.current.startX), division));
      onNotesChange(activeLayerId, activeNotes.map(n => n.id === dragRef.current.noteId ? { ...n, start: newStart } : n));
    };
    const onUp = () => { dragRef.current = null; window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [activeLayerId, activeNotes, division, onNotesChange]);

  const handleEditConfirm = useCallback((divCount) => {
    if (!editing) return;
    onNotesChange(activeLayerId, activeNotes.map(n => n.id === editing.id ? { ...n, dur: DIV_VALUES[division] * divCount } : n));
    setEditing(null); setSelected(null);
  }, [editing, division, activeLayerId, activeNotes, onNotesChange]);

  const handleDelete = useCallback((id) => {
    onNoteDelete(activeLayerId, id);
    setEditing(null); setSelected(null);
  }, [activeLayerId, onNoteDelete]);

  const divVal  = DIV_VALUES[division];
  const totalW  = Math.max(beatsToPx(totalBeats), 800);
  const totalH  = NOTE_ROWS.length * ROW_H;

  const gridLines = [];
  for (let b = 0; b <= totalBeats; b += divVal) {
    const isMeasure = Math.abs(b % 4) < 0.001;
    const isBeat    = Math.abs(b % 1) < 0.001;
    gridLines.push(
      <div key={b} style={{ position:"absolute", left:beatsToPx(b), top:0, width:1, height:"100%", background: isMeasure ? C.borderHi : isBeat ? C.border : "rgba(255,255,255,0.03)", pointerEvents:"none" }} />
    );
  }

  const allNotes = layers.flatMap(l => l.notes.map(n => ({ ...n, layerId: l.id, layerColor: l.color })));
  const canPlaySugg = !playing && hasSuggestion;

  // Pressed key row indices for label highlight
  const pressedRows = new Set(
    (pressedKeys ?? []).map(({ pitch, octave }) => rowIndex(pitch, octave)).filter(r => r >= 0)
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", flex:1, overflow:"hidden" }}>

      {/* Toolbar */}
      <div style={{ display:"flex", alignItems:"center", gap:8, padding:"4px 10px", borderBottom:`1px solid ${C.border}`, background:C.surface, flexShrink:0 }}>
        <button onClick={onPlayReal} style={tbBtn(playing)}>▶ Play</button>
        <button onClick={onPlaySuggestion} disabled={!canPlaySugg} style={tbBtn(!canPlaySugg)}>▶ Suggestion</button>
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:6 }}>
          <span style={{ fontSize:10, color:C.textDim }}>phrase</span>
          <div onClick={onTogglePhrase} style={{ width:28, height:14, borderRadius:7, background: showPhrase ? C.accentPur : C.border, cursor:"pointer", transition:"background 0.2s" }} />
        </div>
      </div>

      {/* Labels + Roll */}
      <div style={{ display:"flex", flex:1, overflow:"hidden" }}>

        {/* Pitch labels */}
        <div ref={labelsRef} style={{ width:40, flexShrink:0, overflowY:"hidden", borderRight:`1px solid ${C.border}`, background:C.surface }}>
          <div style={{ position:"relative", height: totalH }}>
            {NOTE_ROWS.map((r, i) => {
              const isPressed = pressedRows.has(i);
              return (
                <div key={r.label} style={{
                  position:"absolute", top: i * ROW_H, width:"100%", height: ROW_H,
                  display:"flex", alignItems:"center", paddingRight:5, justifyContent:"flex-end",
                  fontSize:9, fontFamily:"monospace",
                  color: r.pitch===0 ? C.accent : IS_BLACK[r.pitch] ? C.textDim : C.text,
                  fontWeight: r.pitch===0 ? 700 : 400,
                  background: isPressed
                    ? `${layerColor ?? C.accent}33`
                    : IS_BLACK[r.pitch] ? C.rowBlack : C.rowWhite,
                  borderBottom:`1px solid rgba(255,255,255,0.025)`,
                  transition: "background 0.05s",
                }}>
                  {r.pitch===0 ? `C${r.octave}` : (!IS_BLACK[r.pitch] ? PITCH_NAMES[r.pitch] : "")}
                </div>
              );
            })}
          </div>
        </div>

        {/* Roll */}
        <div ref={rollRef} onClick={handleRollClick}
          onContextMenu={e => e.preventDefault()}
          style={{ flex:1, overflowX:"auto", overflowY:"auto", position:"relative", cursor: mode==="write" ? "crosshair" : "default" }}
        >
          <div style={{ position:"relative", width:totalW, height: totalH }}>

            {NOTE_ROWS.map((r,i) => (
              <div key={r.label} style={{ position:"absolute", top:i*ROW_H, left:0, width:"100%", height:ROW_H, background: IS_BLACK[r.pitch] ? C.rowBlack : C.rowWhite, borderBottom:`1px solid rgba(255,255,255,0.025)` }} />
            ))}

            {gridLines}

            {allNotes.map(n => (
              <NoteBlock key={`${n.layerId}_${n.id}`} note={n} layerColor={n.layerColor}
                selected={selected === n.id && n.layerId === activeLayerId}
                onClick={handleNoteClick} onDragStart={handleDragStart} onRightClick={handleRightClick} />
            ))}

            {ghostNote && <NoteBlock note={ghostNote} ghost ghostType="unit" layerColor={C.accent} />}
            {showPhrase && ghostPhrase?.map((n,i) => (
              <NoteBlock key={i} note={n} ghost ghostType="phrase" layerColor={C.accentPur} />
            ))}

            {editing && (
              <EditPopup note={editing} division={division}
                onConfirm={handleEditConfirm} onDelete={handleDelete}
                onClose={() => { setEditing(null); setSelected(null); }} />
            )}

            {/* Playhead (blue) */}
            {playheadBeat !== null && (
              <div style={{ position:"absolute", left:beatsToPx(playheadBeat), top:0, width:2, height:"100%", background:C.playhead, opacity:0.85, zIndex:10, pointerEvents:"none", boxShadow:`0 0 8px ${C.playhead}` }} />
            )}

            {/* Cursor (green) */}
            {cursorBeat !== null && (
              <div style={{ position:"absolute", left:beatsToPx(cursorBeat), top:0, width:2, height:"100%", background:CURSOR_COLOR, opacity:0.9, zIndex:9, pointerEvents:"none", boxShadow:`0 0 6px ${CURSOR_COLOR}` }} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function tbBtn(disabled) {
  return {
    background:"transparent",
    border:`1px solid ${disabled ? C.border : C.borderHi}`,
    color: disabled ? C.textDim : C.text,
    borderRadius:3, padding:"3px 10px",
    fontSize:10, cursor: disabled ? "default" : "pointer",
    fontFamily:"monospace",
  };
}
