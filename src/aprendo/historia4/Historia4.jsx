import { useEffect, useState } from "react";
import { UNIDADES, TIPOS_ACT, actId, ACT_GENERAL, ACT_REFUERZO, generarActividad, generarGeneral, generarDeClaves, esClaveH4, construir } from "./engine.js";
import HistoriaJuego from "./HistoriaJuego.jsx";
import { usePermisos } from "../permisos.js";
import { cargarRespuestas, analizarItems } from "../registro.js";

const naranja = "#f59e0b", rojo = "#ef4444";

const Volver = ({ onClick, texto }) => (
  <button onClick={onClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 18, padding: 0 }}>{texto}</button>
);

const Tarjeta = ({ onClick, color, emoji, titulo, desc }) => (
  <button onClick={onClick}
    style={{ background: "#1e293b", border: `2px solid ${color}`, borderRadius: 14, padding: "16px 18px", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 14, width: "100%" }}>
    <span style={{ fontSize: 32 }}>{emoji}</span>
    <div style={{ flex: 1 }}>
      <div style={{ color: "white", fontSize: 16, fontWeight: 700 }}>{titulo}</div>
      <div style={{ color: "#94a3b8", fontSize: 13, marginTop: 2 }}>{desc}</div>
    </div>
  </button>
);

// Historia, Geografía y Ciencias Sociales · 4° Básico (4 unidades del texto del estudiante)
export default function Historia4({ onVolver }) {
  const { puede, email } = usePermisos();
  const [unidadSel, setUnidadSel] = useState(null);
  const [juego, setJuego] = useState(null);
  const [pend, setPend] = useState(null);   // claves por reforzar (null = cargando)

  const cargarPend = async () => {
    try {
      const rows = await cargarRespuestas({ email });
      const p = Object.values(analizarItems(rows)).filter(x => x.pendiente && esClaveH4(x.item) && construir(x.item)).sort((a, b) => b.errores - a.errores);
      setPend(p.map(x => x.item));
    } catch { setPend([]); }
  };
  useEffect(() => { cargarPend(); }, []);

  const salirJuego = () => { setJuego(null); cargarPend(); };
  if (juego) return <HistoriaJuego {...juego} onVolver={salirJuego} textoVolver="← Volver" />;

  const u = UNIDADES.find(x => x.id === unidadSel);
  const visibles = UNIDADES.filter(un => TIPOS_ACT.some(t => puede(actId(un.id, t.id))));
  const verGeneral = puede(ACT_GENERAL), verRefuerzo = puede(ACT_REFUERZO);

  if (u) {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
        <Volver onClick={() => setUnidadSel(null)} texto="← Volver a unidades" />
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div style={{ fontSize: 38, marginBottom: 6 }}>{u.emoji}</div>
          <div style={{ color: "#0f172a", fontSize: 20, fontWeight: 800 }}>Unidad {u.n} · {u.titulo}</div>
          <div style={{ color: "#475569", fontSize: 13, marginTop: 4 }}>Elige un juego</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {TIPOS_ACT.filter(t => puede(actId(u.id, t.id))).map(t => (
            <Tarjeta key={t.id} color={t.id === "ensayo" ? rojo : u.color} emoji={t.emoji} titulo={t.label} desc={t.desc}
              onClick={() => setJuego({ generar: () => generarActividad(u.id, t.id), titulo: `Unidad ${u.n}`, color: u.color })} />
          ))}
        </div>
      </div>
    );
  }

  const nPend = pend ? pend.length : 0;
  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
      <Volver onClick={onVolver} texto="← Volver a asignaturas" />
      <div style={{ textAlign: "center", marginBottom: 22 }}>
        <div style={{ fontSize: 38, marginBottom: 6 }}>🏛️</div>
        <div style={{ color: "#0f172a", fontSize: 20, fontWeight: 800 }}>Historia y Geografía · 4° Básico</div>
        <div style={{ color: "#475569", fontSize: 13, marginTop: 4 }}>Elige una unidad y ¡a explorar!</div>
      </div>

      {visibles.length === 0 && !verGeneral && !verRefuerzo && <div style={{ color: "#475569", fontSize: 14, textAlign: "center", padding: 20 }}>Aún no hay actividades habilitadas para ti en esta asignatura.</div>}

      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 22 }}>
        {visibles.map(un => (
          <Tarjeta key={un.id} color={un.color} emoji={un.emoji} titulo={`Unidad ${un.n} · ${un.corto}`}
            desc={`${TIPOS_ACT.filter(t => puede(actId(un.id, t.id))).length} juegos`} onClick={() => setUnidadSel(un.id)} />
        ))}
      </div>

      {(verGeneral || verRefuerzo) && (
        <>
          <div style={{ color: "#0f172a", fontSize: 15, fontWeight: 800, marginBottom: 10 }}>Todas las unidades</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {verGeneral && <Tarjeta color={rojo} emoji="🎓" titulo="Prueba general" desc="20 preguntas al azar de las 4 unidades"
              onClick={() => setJuego({ generar: () => generarGeneral(20), titulo: "Prueba general", color: rojo })} />}
            {verRefuerzo && (nPend > 0
              ? <Tarjeta color={naranja} emoji="🎯" titulo="Reforzar mis errores" desc={`${nPend} ${nPend === 1 ? "pregunta" : "preguntas"} por reforzar`}
                  onClick={() => setJuego({ generar: () => generarDeClaves(pend, 10), refuerzo: true, titulo: "Reforzar", color: naranja })} />
              : <Tarjeta color="#334155" emoji="🎯" titulo="Reforzar mis errores" desc={pend === null ? "Buscando tus errores…" : "No tienes preguntas por reforzar. ¡Sigue practicando!"} onClick={() => {}} />)}
          </div>
        </>
      )}
    </div>
  );
}
