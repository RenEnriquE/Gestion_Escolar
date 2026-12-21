import { useState } from "react";
import Matematicas from "./matematicas/Matematicas.jsx";
import Mate from "./mate/Mate.jsx";
import Ingles from "./ingles/Ingles.jsx";
import Ingles4 from "./ingles4/Ingles4.jsx";
import Historia4 from "./historia4/Historia4.jsx";
import Lenguaje from "./lenguaje/Lenguaje.jsx";
import Ciencias from "./ciencias/Ciencias.jsx";
import { usePermisos } from "./permisos.js";
import { CURSOS } from "./cursos.js";
import Reporte from "./Reporte.jsx";

// Asignaturas de todos los cursos. Las de 3° mantienen sus ids; las de 4° terminan en 4.
const ASIGNATURAS = [
  { id: "mate",        label: "Matemáticas",             emoji: "➗", color: "#0ea5e9", activo: true  },
  { id: "matematicas", label: "Habilidades Matemáticas", emoji: "🧩", color: "#3b82f6", activo: true  },
  { id: "lenguaje",    label: "Lenguaje y Comunicación", emoji: "📖", color: "#8b5cf6", activo: true  },
  { id: "ingles",      label: "Inglés",                  emoji: "🌎", color: "#10b981", activo: true  },
  { id: "ciencias",    label: "Ciencias Naturales",      emoji: "🔬", color: "#84cc16", activo: true  },
  { id: "historia",    label: "Historia",                emoji: "🏛️", color: "#f59e0b", activo: false },
  { id: "tecnologia",  label: "Tecnología",              emoji: "💻", color: "#ef4444", activo: false },
  { id: "ingles4",     label: "Inglés",                  emoji: "🌎", color: "#10b981", activo: true  },
  { id: "mate4",       label: "Matemáticas",             emoji: "➗", color: "#0ea5e9", activo: false },
  { id: "lenguaje4",   label: "Lenguaje y Comunicación", emoji: "📖", color: "#8b5cf6", activo: false },
  { id: "ciencias4",   label: "Ciencias Naturales",      emoji: "🔬", color: "#84cc16", activo: false },
  { id: "historia4",   label: "Historia y Geografía",    emoji: "🏛️", color: "#f59e0b", activo: true  },
];

const CLAVE_CURSO = "aprendo_curso";
const leerCurso = () => { try { return localStorage.getItem(CLAVE_CURSO) || null; } catch { return null; } };
const guardarCurso = (id) => { try { id ? localStorage.setItem(CLAVE_CURSO, id) : localStorage.removeItem(CLAVE_CURSO); } catch {} };

export default function Aprendo() {
  const [asignatura, setAsignatura] = useState(null);
  const [cursoSel, setCursoSel] = useState(leerCurso);
  const { puede, esAdmin } = usePermisos();

  // Un curso se ofrece si tiene alguna asignatura activa que esta persona pueda ver
  const asigsDe = (c) => ASIGNATURAS.filter(a => c.asignaturas.includes(a.id) && puede(a.id));
  const cursosVisibles = CURSOS.filter(c => asigsDe(c).some(a => a.activo));
  const unico = cursosVisibles.length === 1 ? cursosVisibles[0] : null;
  const curso = unico || cursosVisibles.find(c => c.id === cursoSel) || null;

  const elegirCurso = (id) => { setCursoSel(id); guardarCurso(id); };
  const cambiarCurso = () => { setCursoSel(null); guardarCurso(null); setAsignatura(null); };
  const volver = () => setAsignatura(null);

  if (asignatura === "mate") return <Mate onVolver={volver} />;
  if (asignatura === "matematicas") return <Matematicas onVolver={volver} />;
  if (asignatura === "ingles") return <Ingles onVolver={volver} />;
  if (asignatura === "ingles4") return <Ingles4 onVolver={volver} />;
  if (asignatura === "historia4") return <Historia4 onVolver={volver} />;
  if (asignatura === "ciencias") return <Ciencias onVolver={volver} />;
  if (asignatura === "lenguaje") return <Lenguaje onVolver={volver} />;
  if (asignatura === "reporte" && esAdmin) return <Reporte onVolver={volver} />;

  const BotonReporte = () => esAdmin && (
    <button onClick={() => setAsignatura("reporte")}
      style={{ display: "block", width: "100%", marginTop: 18, background: "#0f172a", border: "2px dashed #f59e0b", borderRadius: 14, padding: "14px 16px", cursor: "pointer", color: "#f59e0b", fontSize: 14, fontWeight: 700 }}>
      📊 Reporte (solo administradores)
    </button>
  );

  // ── 1. Elegir curso ──────────────────────────────────────────────────────
  if (!curso) {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "8px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 42, marginBottom: 8 }}>🎓</div>
          <div style={{ color: "#0f172a", fontSize: 22, fontWeight: 800 }}>¡Aprendo!</div>
          <div style={{ color: "#475569", fontSize: 14, marginTop: 4 }}>¿Qué curso quieres practicar?</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {cursosVisibles.length === 0 && <div style={{ color: "#475569", fontSize: 14, textAlign: "center", padding: 20 }}>Aún no hay contenidos habilitados para ti.</div>}
          {cursosVisibles.map(c => (
            <button key={c.id} onClick={() => elegirCurso(c.id)}
              style={{ background: "#1e293b", border: `2px solid ${c.color}`, borderRadius: 16, padding: "22px 20px", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 18 }}>
              <span style={{ fontSize: 44 }}>{c.emoji}</span>
              <div>
                <div style={{ color: "white", fontSize: 20, fontWeight: 800 }}>{c.label}</div>
                <div style={{ color: "#94a3b8", fontSize: 13, marginTop: 3 }}>{c.desc}</div>
              </div>
            </button>
          ))}
        </div>
        <BotonReporte />
      </div>
    );
  }

  // ── 2. Elegir asignatura del curso ───────────────────────────────────────
  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "8px 0" }}>
      {!unico && (
        <button onClick={cambiarCurso} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 14, padding: 0 }}>← Cambiar de curso</button>
      )}
      <div style={{ textAlign: "center", marginBottom: 28 }}>
        <div style={{ fontSize: 42, marginBottom: 8 }}>{curso.emoji}</div>
        <div style={{ color: "#0f172a", fontSize: 22, fontWeight: 800 }}>¡Aprendo! · {curso.label}</div>
        <div style={{ color: "#475569", fontSize: 14, marginTop: 4 }}>Elige una asignatura para practicar</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {asigsDe(curso).map(a => (
          <button key={a.id} onClick={() => a.activo && setAsignatura(a.id)}
            style={{
              background: a.activo ? "#1e293b" : "#0f172a",
              border: `2px solid ${a.activo ? a.color : "#1e293b"}`,
              borderRadius: 16, padding: "22px 16px",
              cursor: a.activo ? "pointer" : "not-allowed",
              textAlign: "center", opacity: a.activo ? 1 : 0.4,
              transition: "all 0.2s"
            }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>{a.emoji}</div>
            <div style={{ color: a.activo ? "white" : "#64748b", fontSize: 14, fontWeight: 700 }}>{a.label}</div>
            {!a.activo && <div style={{ color: "#475569", fontSize: 11, marginTop: 4 }}>Próximamente</div>}
          </button>
        ))}
      </div>
      <BotonReporte />
    </div>
  );
}
