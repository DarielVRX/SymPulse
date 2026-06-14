import { useState } from "react";
import { C } from "./theme.js";

export function LayerBar({ layers, activeLayer, onSelect, onAdd, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(null);

  return (
    <div style={{
      display:"flex", alignItems:"center", gap:6,
      padding:"4px 10px",
      borderBottom:`1px solid ${C.border}`,
      background: C.surface,
      overflowX:"auto",
      flexShrink: 0,
    }}>
      <span style={{ fontSize:10, color:C.textDim, fontFamily:"monospace", marginRight:4, whiteSpace:"nowrap" }}>
        Layers
      </span>

      {layers.map((layer, i) => (
        <div key={layer.id} style={{ display:"flex", alignItems:"center", gap:0 }}>
          <button
            onClick={() => onSelect(layer.id)}
            style={{
              background: activeLayer === layer.id ? layer.color + "22" : "transparent",
              border:`1px solid ${activeLayer === layer.id ? layer.color : C.border}`,
              borderRight: "none",
              borderRadius:"3px 0 0 3px",
              color: activeLayer === layer.id ? layer.color : C.textDim,
              padding:"2px 10px",
              fontSize:10, cursor:"pointer", fontFamily:"monospace",
              whiteSpace:"nowrap",
            }}
          >
            {layer.name || `Layer ${i+1}`}
            <span style={{
              display:"inline-block", width:7, height:7,
              borderRadius:"50%", background:layer.color,
              marginLeft:5, verticalAlign:"middle",
            }} />
          </button>

          {layers.length > 1 && (
            confirmDelete === layer.id ? (
              <div style={{ display:"flex" }}>
                <button
                  onClick={() => { onDelete(layer.id); setConfirmDelete(null); }}
                  style={{ ...iconBtn, borderRadius:0, background:"rgba(224,85,85,0.2)", color:C.danger, borderColor:C.danger }}
                >✓</button>
                <button
                  onClick={() => setConfirmDelete(null)}
                  style={{ ...iconBtn, borderRadius:"0 3px 3px 0", borderLeft:"none" }}
                >✕</button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDelete(layer.id)}
                title="Delete layer (cannot undo)"
                style={{ ...iconBtn, borderRadius:"0 3px 3px 0" }}
              >×</button>
            )
          )}
        </div>
      ))}

      {layers.length < 6 && (
        <button
          onClick={onAdd}
          style={{
            background:"transparent", border:`1px dashed ${C.border}`,
            color:C.textDim, borderRadius:3,
            padding:"2px 8px", fontSize:10,
            cursor:"pointer", fontFamily:"monospace",
          }}
        >+ layer</button>
      )}
    </div>
  );
}

const iconBtn = {
  background:"transparent",
  border:`1px solid #2a2a32`,
  color:"#5a5a6e",
  padding:"2px 5px",
  fontSize:11, cursor:"pointer",
};
