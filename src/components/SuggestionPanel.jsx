import { PITCH_NAMES } from "../utils/tokenize.js";
import { durTokenToBeats } from "../utils/quantize.js";
import { C } from "./theme.js";

const DUR_LABELS = ["32n","16n","d16n","8n","d8n","4n","d4n","2n","d2n","1n"];

export function SuggestionPanel({
  noteSuggestions,
  phraseSuggestions,
  onPreview,
  onConfirm,
  previewIndex,
  previewType,
  isMobile,
  mobileTab,
  setMobileTab,
}) {
  if (isMobile) {
    return (
      <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
        {/* Tabs */}
        <div style={{ display:"flex", borderBottom:`1px solid ${C.border}` }}>
          {["notes","phrases"].map(t => (
            <button
              key={t}
              onClick={() => setMobileTab(t)}
              style={{
                flex:1, padding:"6px 0",
                background:"transparent", border:"none",
                borderBottom:`2px solid ${mobileTab===t ? C.accent : "transparent"}`,
                color: mobileTab===t ? C.accent : C.textDim,
                fontSize:11, cursor:"pointer", fontFamily:"monospace",
              }}
            >{t}</button>
          ))}
        </div>
        <div style={{ flex:1, overflowY:"auto" }}>
          {mobileTab === "notes"
            ? <NoteList items={noteSuggestions} onPreview={onPreview} onConfirm={onConfirm} previewIndex={previewIndex} previewType={previewType} />
            : <PhraseList items={phraseSuggestions} onPreview={onPreview} onConfirm={onConfirm} previewIndex={previewIndex} previewType={previewType} />
          }
        </div>
      </div>
    );
  }

  return (
    <div style={{
      display:"flex", flexDirection:"column",
      width:200, flexShrink:0,
      borderLeft:`1px solid ${C.border}`,
      background:C.surface, overflow:"hidden",
    }}>
      {/* Notes section */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", borderBottom:`1px solid ${C.border}`, overflow:"hidden" }}>
        <SectionHeader label="Note suggestions" />
        <div style={{ flex:1, overflowY:"auto" }}>
          <NoteList
            items={noteSuggestions}
            onPreview={onPreview}
            onConfirm={onConfirm}
            previewIndex={previewIndex}
            previewType={previewType}
          />
        </div>
      </div>

      {/* Phrases section */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
        <SectionHeader label="Phrase suggestions" />
        <div style={{ flex:1, overflowY:"auto" }}>
          <PhraseList
            items={phraseSuggestions}
            onPreview={onPreview}
            onConfirm={onConfirm}
            previewIndex={previewIndex}
            previewType={previewType}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Note list ────────────────────────────────────────────────────────────────
function NoteList({ items, onPreview, onConfirm, previewIndex, previewType }) {
  if (!items || items.length === 0) {
    return <Empty />;
  }
  return (
    <div>
      {items.map((tok, i) => {
        const active = previewIndex === i && previewType === "note";
        return (
          <div
            key={i}
            onClick={() => onPreview("note", i)}
            style={itemStyle(active)}
          >
            <div style={{ display:"flex", alignItems:"center", gap:6, flex:1 }}>
              <span style={{ fontSize:10, color:C.textDim, fontFamily:"monospace", minWidth:14 }}>{i+1}</span>
              <span style={{
                fontSize:13, fontFamily:"monospace", fontWeight:700,
                color: active ? C.accent : C.text,
              }}>
                {PITCH_NAMES[tok.pitch]}<span style={{ fontSize:10, color:C.textDim }}>{tok.octave}</span>
              </span>
              <span style={{ fontSize:9, color:C.textDim, marginLeft:"auto" }}>
                {DUR_LABELS[tok.dur_token] ?? tok.dur_token}
              </span>
            </div>
            <button
              onClick={e => { e.stopPropagation(); onConfirm("note", i); }}
              style={confirmBtn(active)}
            >✓</button>
          </div>
        );
      })}
    </div>
  );
}

// ─── Phrase list ──────────────────────────────────────────────────────────────
function PhraseList({ items, onPreview, onConfirm, previewIndex, previewType }) {
  if (!items || items.length === 0) {
    return <Empty />;
  }
  return (
    <div>
      {items.map((phrase, i) => {
        const active = previewIndex === i && previewType === "phrase";
        const noteCount = phrase.filter(t => t.pitch < 12).length;
        const pitchSet  = [...new Set(phrase.filter(t => t.pitch < 12).map(t => PITCH_NAMES[t.pitch]))];

        return (
          <div key={i} onClick={() => onPreview("phrase", i)} style={itemStyle(active)}>
            <div style={{ flex:1 }}>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                <span style={{ fontSize:10, color:C.textDim, fontFamily:"monospace", minWidth:14 }}>{i+1}</span>
                <span style={{ fontSize:10, color: active ? C.accentPur : C.text, fontFamily:"monospace" }}>
                  {noteCount} notes
                </span>
              </div>
              {/* Contour mini-viz */}
              <PhraseContour tokens={phrase} active={active} />
              <div style={{ fontSize:9, color:C.textDim, marginTop:2 }}>
                {pitchSet.slice(0,6).join(" ")}
                {pitchSet.length > 6 ? "…" : ""}
              </div>
            </div>
            <button
              onClick={e => { e.stopPropagation(); onConfirm("phrase", i); }}
              style={confirmBtn(active, true)}
            >✓</button>
          </div>
        );
      })}
    </div>
  );
}

// ─── Phrase contour mini-viz ──────────────────────────────────────────────────
function PhraseContour({ tokens, active }) {
  const notes = tokens.filter(t => t.pitch < 12);
  if (notes.length < 2) return null;
  const pitches = notes.map(t => t.pitch + t.octave * 12);
  const min = Math.min(...pitches);
  const max = Math.max(...pitches);
  const range = max - min || 1;
  const W = 160, H = 20;
  const pts = notes.map((_, i) => {
    const x = (i / (notes.length - 1)) * W;
    const y = H - ((pitches[i] - min) / range) * H;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg width={W} height={H} style={{ display:"block", marginTop:3 }}>
      <polyline
        points={pts}
        fill="none"
        stroke={active ? C.accentPur : C.borderHi}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function SectionHeader({ label }) {
  return (
    <div style={{
      padding:"5px 10px",
      fontSize:9, color:C.textDim,
      fontFamily:"monospace", textTransform:"uppercase",
      letterSpacing:"0.08em",
      borderBottom:`1px solid ${C.border}`,
      flexShrink:0,
    }}>{label}</div>
  );
}

function Empty() {
  return (
    <div style={{ padding:12, fontSize:10, color:C.textDim, fontFamily:"monospace", textAlign:"center" }}>
      press generate
    </div>
  );
}

function itemStyle(active) {
  return {
    display:"flex", alignItems:"center", gap:6,
    padding:"6px 10px",
    borderBottom:`1px solid ${C.border}`,
    background: active ? "rgba(79,142,247,0.07)" : "transparent",
    cursor:"pointer",
    transition:"background 0.1s",
  };
}

function confirmBtn(active, isPurple = false) {
  return {
    background:"transparent",
    border:`1px solid ${active ? (isPurple ? C.accentPur : C.accent) : C.border}`,
    color: active ? (isPurple ? C.accentPur : C.accent) : C.textDim,
    borderRadius:3, padding:"2px 6px",
    fontSize:10, cursor:"pointer", fontFamily:"monospace",
    flexShrink:0,
  };
}
