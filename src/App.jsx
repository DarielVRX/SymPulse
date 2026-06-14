import { useState, useCallback, useEffect, useRef } from "react";
import { TopBar }          from "./components/TopBar.jsx";
import { LayerBar }        from "./components/LayerBar.jsx";
import { PianoRoll }       from "./components/PianoRoll.jsx";
import { Piano }           from "./components/Piano.jsx";
import { Timeline }        from "./components/Timeline.jsx";
import { SuggestionPanel } from "./components/SuggestionPanel.jsx";
import { useONNX }         from "./hooks/useONNX.js";
import { usePlayback }     from "./hooks/usePlayback.js";
import { C }               from "./components/theme.js";
import {
  notesToTokens, extractContextPhrases, tokensToNotes,
} from "./utils/tokenize.js";
import { durTokenToBeats } from "./utils/quantize.js";

const DEFAULT_TOTAL_BEATS = 16;

function makeLayer(id, colorIdx) {
  return { id, name:`L${id}`, color: C.layers[colorIdx % C.layers.length], notes:[] };
}
let _layerId = 1;

function useIsMobile() {
  const [mobile, setMobile] = useState(window.innerWidth < 700);
  useEffect(() => {
    const h = () => setMobile(window.innerWidth < 700);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return mobile;
}

export default function App() {
  const isMobile = useIsMobile();

  const [instrument,      setInstrument]      = useState(0);
  const [genre,           setGenre]           = useState(10);
  const [temperature,     setTemperature]     = useState(1.0);
  const [division,        setDivision]        = useState("1/4");
  const [numDivs,         setNumDivs]         = useState(2);
  const [mode,            setMode]            = useState("free");
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [showPhrase,      setShowPhrase]      = useState(false);
  const [bpm,             setBpm]             = useState(120);

  const [layers,        setLayers]        = useState([makeLayer(1, 0)]);
  const [activeLayerId, setActiveLayerId] = useState(1);

  const [noteSuggestions,   setNoteSuggestions]   = useState([]);
  const [phraseSuggestions, setPhraseSuggestions] = useState([]);
  const [previewIndex,      setPreviewIndex]       = useState(null);
  const [previewType,       setPreviewType]        = useState(null);

  const [playheadBeat,    setPlayheadBeat]    = useState(null);
  const [cursorBeat,      setCursorBeat]      = useState(0);
  const [pressedKeys,     setPressedKeys]     = useState([]);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [mobileTab,       setMobileTab]       = useState("notes");

  const { infer, loading, inferring, error, loadModel } = useONNX();
  const { play, stop, cancelNote, playing } = usePlayback();

  const genTimerRef = useRef(null);

  useEffect(() => { loadModel(); }, [loadModel]);

  // ── Total beats = max of DEFAULT or content end ──
  const activeLayer  = layers.find(l => l.id === activeLayerId);
  const activeNotes  = activeLayer?.notes ?? [];
  const contentEnd   = layers.flatMap(l => l.notes).reduce((m, n) => Math.max(m, n.start + n.dur), 0);
  const totalBeats   = Math.max(DEFAULT_TOTAL_BEATS, Math.ceil(contentEnd / 4) * 4 + 4);

  // ── Auto-generate ──
  const triggerGenerate = useCallback((layerNotes, inst, gen, temp, div) => {
    if (!showSuggestions) return;
    clearTimeout(genTimerRef.current);
    genTimerRef.current = setTimeout(async () => {
      const context = extractContextPhrases(notesToTokens(layerNotes), 4);
      const result  = await infer({ contextTokens: context, instrument: inst, genre: gen > 9 ? 10 : gen, temperature: temp, division: div, source: 1 });
      if (!result) return;
      setNoteSuggestions(result.noteSuggestions);
      setPhraseSuggestions(result.phraseSuggestions);
      setPreviewIndex(null);
      setPreviewType(null);
    }, 600);
  }, [showSuggestions, infer]);

  useEffect(() => {
    if (!showSuggestions) return;
    triggerGenerate(activeNotes, instrument, genre, temperature, division);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayerId, activeNotes, instrument, genre, temperature, division, showSuggestions]);

  // ── Layer ops ──
  const handleAddLayer = useCallback(() => {
    _layerId++;
    const newLayer = makeLayer(_layerId, layers.length);
    setLayers(ls => [...ls, newLayer]);
    setActiveLayerId(_layerId);
  }, [layers.length]);

  const handleDeleteLayer = useCallback((id) => {
    setLayers(ls => {
      const next = ls.filter(l => l.id !== id);
      if (activeLayerId === id && next.length > 0) setActiveLayerId(next[0].id);
      return next;
    });
  }, [activeLayerId]);

  const handleNotesChange = useCallback((layerId, notes) => {
    setLayers(ls => ls.map(l => l.id === layerId ? { ...l, notes } : l));
  }, []);

  // ── Note delete (also cancels sound) ──
  const handleNoteDelete = useCallback((layerId, noteId) => {
    cancelNote(noteId);
    setLayers(ls => ls.map(l => l.id === layerId ? { ...l, notes: l.notes.filter(n => n.id !== noteId) } : l));
  }, [cancelNote]);

  // ── Piano input ──
  const handleNoteInput = useCallback((noteData) => {
    if (mode !== "write") return;
    const layer = layers.find(l => l.id === activeLayerId);
    if (!layer) return;

    const overlaps = layer.notes.some(n =>
      noteData.start < n.start + n.dur - 0.001 &&
      noteData.start + noteData.dur > n.start + 0.001
    );

    if (overlaps) {
      // Auto-create new layer (sync, no async needed)
      _layerId++;
      const newLayer = makeLayer(_layerId, layers.length);
      const note = { ...noteData, id: Date.now(), confirmed: true, isRest: false };
      setLayers(ls => [...ls, { ...newLayer, notes: [note] }]);
      setActiveLayerId(_layerId);
      return;
    }

    const note = { ...noteData, id: Date.now(), confirmed: true, isRest: false };
    handleNotesChange(activeLayerId, [...layer.notes, note]);
  }, [mode, layers, activeLayerId, handleNotesChange]);

  const handleRestInput = useCallback((restData) => {
    if (mode !== "write") return;
    const layer = layers.find(l => l.id === activeLayerId);
    if (!layer) return;
    handleNotesChange(activeLayerId, [...layer.notes, { ...restData, id: Date.now(), confirmed: true, isRest: true, pitch:-1, octave:-1 }]);
  }, [mode, layers, activeLayerId, handleNotesChange]);

  // ── Preview / Confirm ──
  const handlePreview = useCallback((type, index) => { setPreviewType(type); setPreviewIndex(index); }, []);

  const handleConfirm = useCallback((type, index) => {
    const layer = layers.find(l => l.id === activeLayerId);
    if (!layer) return;
    const startBeat = layer.notes.length > 0 ? Math.max(...layer.notes.map(n => n.start + n.dur)) : 0;
    let newNotes = [];
    if (type === "note") {
      const tok = noteSuggestions[index];
      if (!tok) return;
      newNotes = [{ id: Date.now(), pitch: tok.pitch, octave: tok.octave, start: startBeat, dur: durTokenToBeats(tok.dur_token), confirmed: true, isRest: false }];
    } else {
      const phrase = phraseSuggestions[index];
      if (!phrase) return;
      newNotes = tokensToNotes(phrase, startBeat);
    }
    handleNotesChange(activeLayerId, [...layer.notes, ...newNotes]);
    setPreviewIndex(null); setPreviewType(null);
  }, [layers, activeLayerId, noteSuggestions, phraseSuggestions, handleNotesChange]);

  // ── Ghost notes ──
  const contextEnd = activeNotes.length > 0 ? Math.max(...activeNotes.map(n => n.start + n.dur)) : 0;

  const ghostNote = (showSuggestions && previewType === "note" && noteSuggestions[previewIndex])
    ? (() => { const t = noteSuggestions[previewIndex]; return { pitch: t.pitch, octave: t.octave, start: contextEnd, dur: durTokenToBeats(t.dur_token) }; })()
    : null;

  const ghostPhrase = (showSuggestions && previewType === "phrase" && phraseSuggestions[previewIndex])
    ? tokensToNotes(phraseSuggestions[previewIndex], contextEnd)
    : null;

  // ── Playback ──
  const handlePlayReal = useCallback(async () => {
    if (!activeLayer) return;
    await play({ notes: activeLayer.notes, instrument, bpm, startBeat: cursorBeat, onPosition: setPlayheadBeat, onEnd: () => setPlayheadBeat(null) });
  }, [activeLayer, instrument, bpm, cursorBeat, play]);

  const handlePlaySuggestion = useCallback(async () => {
    const suggNotes = ghostNote ? [ghostNote] : ghostPhrase;
    if (!suggNotes?.length) return;
    const previewStart = Math.max(0, contextEnd - 4);
    const contextWindow = activeNotes.filter(n => n.start + n.dur > previewStart);
    const notes = [...contextWindow, ...suggNotes];
    await play({ notes, instrument, bpm, startBeat: previewStart, onPosition: setPlayheadBeat, onEnd: () => setPlayheadBeat(null) });
  }, [ghostNote, ghostPhrase, activeNotes, contextEnd, instrument, bpm, play]);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const handler = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space" && !e.ctrlKey) { e.preventDefault(); playing ? stop() : handlePlayReal(); return; }
      if (e.code === "Space" && e.ctrlKey)  { e.preventDefault(); playing ? stop() : handlePlaySuggestion(); return; }
      if (e.ctrlKey && e.key === "f") { e.preventDefault(); setMode("free"); return; }
      if (e.ctrlKey && e.key === "w") { e.preventDefault(); setMode("write"); return; }
      const num = parseInt(e.key);
      if (num >= 1 && num <= 6) {
        if (e.ctrlKey && e.shiftKey) { e.preventDefault(); handleConfirm("phrase", num-1); return; }
        if (e.ctrlKey)               { e.preventDefault(); handleConfirm("note",   num-1); return; }
        if (e.shiftKey)              { e.preventDefault(); handlePreview("phrase",  num-1); return; }
        e.preventDefault(); handlePreview("note", num-1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [playing, stop, handlePlayReal, handlePlaySuggestion, handleConfirm, handlePreview]);

  const hasSuggestion = !!(ghostNote || ghostPhrase?.length);

  // ── Shared roll/timeline scroll ref ──
  const rollScrollRef = useRef(0);

  const topBar = (
    <TopBar
      instrument={instrument} setInstrument={setInstrument}
      genre={genre}           setGenre={setGenre}
      temperature={temperature} setTemperature={setTemperature}
      division={division}     setDivision={setDivision}
      numDivs={numDivs}       setNumDivs={setNumDivs}
      mode={mode}             setMode={setMode}
      showSuggestions={showSuggestions} setShowSuggestions={setShowSuggestions}
      inferring={inferring}
      bpm={bpm} setBpm={setBpm}
      isMobile={isMobile}
    />
  );

  const layerBar = (
    <LayerBar layers={layers} activeLayer={activeLayerId}
      onSelect={setActiveLayerId} onAdd={handleAddLayer} onDelete={handleDeleteLayer} />
  );

  const timeline = (
    <Timeline cursorBeat={cursorBeat} onCursorChange={setCursorBeat} totalBeats={totalBeats} />
  );

  const roll = (
    <PianoRoll
      layers={layers} activeLayerId={activeLayerId}
      division={division} numDivs={numDivs} mode={mode}
      onNotesChange={handleNotesChange} onNoteDelete={handleNoteDelete}
      ghostNote={ghostNote} ghostPhrase={ghostPhrase}
      showPhrase={showPhrase} onTogglePhrase={() => setShowPhrase(p => !p)}
      playheadBeat={playheadBeat} cursorBeat={cursorBeat}
      onPlayReal={playing ? stop : handlePlayReal}
      onPlaySuggestion={playing ? stop : handlePlaySuggestion}
      hasSuggestion={hasSuggestion} playing={playing}
      pressedKeys={pressedKeys}
      layerColor={activeLayer?.color ?? C.accent}
      totalBeats={totalBeats}
    />
  );

  const piano = (
    <Piano
      mode={mode} division={division} numDivs={numDivs}
      onNoteInput={handleNoteInput} onRestInput={handleRestInput}
      isMobile={isMobile}
      cursorBeat={cursorBeat}
      onCursorAdvance={setCursorBeat}
      onPressedKeysChange={setPressedKeys}
    />
  );

  const suggestions = showSuggestions && (
    <SuggestionPanel
      noteSuggestions={noteSuggestions} phraseSuggestions={phraseSuggestions}
      onPreview={handlePreview} onConfirm={handleConfirm}
      previewIndex={previewIndex} previewType={previewType}
      isMobile={isMobile} mobileTab={mobileTab} setMobileTab={setMobileTab}
    />
  );

  const errBanner = error && (
    <div style={{ background:"rgba(224,85,85,0.15)", borderBottom:`1px solid ${C.danger}`, padding:"4px 14px", fontSize:10, color:C.danger, fontFamily:"monospace" }}>{error}</div>
  );

  const loadOverlay = loading && (
    <div style={{ position:"fixed", inset:0, background:"rgba(14,14,16,0.85)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:100, fontSize:12, color:C.textDim, fontFamily:"monospace" }}>loading model…</div>
  );

  if (isMobile) {
    return (
      <div style={{ background:C.bg, height:"100dvh", display:"flex", flexDirection:"column", overflow:"hidden", color:C.text }}>
        {loadOverlay}{topBar}{errBanner}{layerBar}{timeline}
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden", position:"relative" }}>
          {roll}{piano}
          {showSuggestions && mobilePanelOpen && (
            <div style={{ position:"absolute", bottom:36, left:0, right:0, height:"55%", background:C.surface, borderTop:`1px solid ${C.border}`, display:"flex", flexDirection:"column", zIndex:30 }}>
              {suggestions}
            </div>
          )}
          <div style={{ position:"absolute", bottom:0, left:0, right:0, height:36, background:C.surface, borderTop:`1px solid ${C.border}`, display:"flex", alignItems:"center", justifyContent:"space-around", padding:"0 10px", zIndex:31 }}>
            {["notes","phrases"].map(t => (
              <button key={t} onClick={() => { setMobileTab(t); setMobilePanelOpen(o => mobileTab===t ? !o : true); }}
                style={{ background:"transparent", border:`1px solid ${mobilePanelOpen && mobileTab===t ? C.accent : C.border}`, color: mobilePanelOpen && mobileTab===t ? C.accent : C.textDim, borderRadius:3, padding:"3px 10px", fontSize:10, cursor:"pointer", fontFamily:"monospace" }}
              >{t}</button>
            ))}
            <button onClick={playing ? stop : handlePlayReal} style={{ background:"transparent", border:`1px solid ${C.border}`, color:C.text, borderRadius:3, padding:"3px 10px", fontSize:10, cursor:"pointer", fontFamily:"monospace" }}>{playing ? "■" : "▶"}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background:C.bg, height:"100vh", display:"flex", flexDirection:"column", overflow:"hidden", color:C.text }}>
      {loadOverlay}{topBar}{errBanner}{layerBar}{timeline}
      <div style={{ flex:1, display:"flex", overflow:"hidden" }}>
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
          {roll}{piano}
        </div>
        {suggestions}
      </div>
    </div>
  );
}
