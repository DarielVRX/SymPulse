import { useState } from "react";
import { GM_FAMILIES, GENRE_NAMES, EXCLUDED_INSTRUMENTS } from "../utils/tokenize.js";
import { DIVISIONS } from "../utils/quantize.js";
import { C } from "./theme.js";

export function TopBar({
  instrument, setInstrument,
  genre,      setGenre,
  temperature, setTemperature,
  division,   setDivision,
  numDivs,    setNumDivs,
  mode,       setMode,
  showSuggestions, setShowSuggestions,
  onGenerate,
  inferring,
  bpm, setBpm,
  isMobile,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const controls = (
    <div style={{ display:"flex", flexWrap:"wrap", gap:10, alignItems:"center" }}>
      <Select label="Inst" value={instrument} onChange={v => setInstrument(Number(v))}>
        {GM_FAMILIES.map((n,i) => (
          <option key={i} value={i} disabled={EXCLUDED_INSTRUMENTS.includes(i)}>
            {i} — {n}{EXCLUDED_INSTRUMENTS.includes(i) ? " (N/A)" : ""}
          </option>
        ))}
      </Select>

      <Select label="Genre" value={genre} onChange={v => setGenre(Number(v))}>
        {GENRE_NAMES.map((n,i) => <option key={i} value={i}>{n}</option>)}
        <option value={10}>— None —</option>
      </Select>

      <Select label="Division" value={division} onChange={setDivision}>
        {DIVISIONS.map(d => <option key={d} value={d}>{d}</option>)}
      </Select>

      <label style={labelStyle}>
        <span style={{ color: C.textDim, fontSize:11 }}>Length</span>
        <input
          type="number" min={1} max={64} value={numDivs}
          onChange={e => setNumDivs(Math.max(1, parseInt(e.target.value)||1))}
          style={{ ...inputStyle, width:44 }}
        />
      </label>

      <label style={labelStyle}>
        <span style={{ color: C.textDim, fontSize:11 }}>BPM</span>
        <input
          type="number" min={40} max={240} value={bpm}
          onChange={e => setBpm(Math.max(40, Math.min(240, parseInt(e.target.value)||120)))}
          style={{ ...inputStyle, width:44 }}
        />
      </label>

      <label style={labelStyle}>
        <span style={{ color: C.textDim, fontSize:11 }}>Temp</span>
        <input
          type="range" min={0.1} max={2.0} step={0.05} value={temperature}
          onChange={e => setTemperature(parseFloat(e.target.value))}
          style={{ width:70, accentColor: C.accent }}
        />
        <span style={{ color: C.textDim, fontSize:11, minWidth:28 }}>{temperature.toFixed(2)}</span>
      </label>

      <Toggle
        active={showSuggestions}
        onClick={() => setShowSuggestions(s => !s)}
        label="Suggest"
      />
    </div>
  );

  if (isMobile) {
    return (
      <div style={{ background: C.surface, borderBottom:`1px solid ${C.border}`, padding:"8px 12px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          {/* Mode toggle always visible */}
          <ModeToggle mode={mode} setMode={setMode} />

          <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
            <GenerateBtn onGenerate={onGenerate} inferring={inferring} />
            <button
              onClick={() => setDrawerOpen(o => !o)}
              style={{ ...btnStyle, background: drawerOpen ? C.borderHi : C.surface }}
            >☰</button>
          </div>
        </div>

        {drawerOpen && (
          <div style={{ marginTop:10, paddingTop:10, borderTop:`1px solid ${C.border}` }}>
            {controls}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{
      background: C.surface,
      borderBottom:`1px solid ${C.border}`,
      padding:"8px 14px",
      display:"flex", alignItems:"center", gap:12, flexWrap:"wrap",
    }}>
      <ModeToggle mode={mode} setMode={setMode} />
      <div style={{ width:1, height:20, background:C.border }} />
      {controls}
      <div style={{ marginLeft:"auto" }}>
        <GenerateBtn onGenerate={onGenerate} inferring={inferring} />
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function ModeToggle({ mode, setMode }) {
  return (
    <div style={{ display:"flex", gap:0, border:`1px solid ${C.border}`, borderRadius:4, overflow:"hidden" }}>
      {["free","write"].map(m => (
        <button
          key={m}
          onClick={() => setMode(m)}
          style={{
            background: mode===m ? C.accent : C.surface,
            color: mode===m ? "#fff" : C.textDim,
            border:"none", padding:"4px 10px",
            fontSize:11, cursor:"pointer", fontFamily:"monospace",
            textTransform:"uppercase", letterSpacing:"0.05em",
          }}
        >{m}</button>
      ))}
    </div>
  );
}

function GenerateBtn({ onGenerate, inferring }) {
  return (
    <button
      onClick={onGenerate}
      disabled={inferring}
      style={{
        ...btnStyle,
        background: inferring ? C.borderHi : C.accent,
        color: "#fff",
        opacity: inferring ? 0.7 : 1,
        minWidth:90,
      }}
    >
      {inferring ? "…" : "Generate"}
    </button>
  );
}

function Select({ label, value, onChange, children }) {
  return (
    <label style={labelStyle}>
      <span style={{ color: C.textDim, fontSize:11 }}>{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={selectStyle}
      >{children}</select>
    </label>
  );
}

function Toggle({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      style={{
        ...btnStyle,
        background: active ? "rgba(79,142,247,0.15)" : C.surface,
        border:`1px solid ${active ? C.accent : C.border}`,
        color: active ? C.accent : C.textDim,
      }}
    >{label}</button>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const labelStyle = {
  display:"flex", alignItems:"center", gap:5,
};

const inputStyle = {
  background:"#1e1e24", border:`1px solid #2a2a32`,
  color:"#c8c8d4", borderRadius:4, padding:"3px 6px",
  fontSize:11, outline:"none", fontFamily:"monospace",
};

const selectStyle = {
  ...inputStyle, cursor:"pointer",
};

const btnStyle = {
  background:"#18181c", border:`1px solid #2a2a32`,
  color:"#c8c8d4", borderRadius:4, padding:"4px 10px",
  fontSize:11, cursor:"pointer", fontFamily:"monospace",
};
