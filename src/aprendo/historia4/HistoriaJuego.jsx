import { useMemo, useState } from "react";
import { usePermisos } from "../permisos.js";
import { registrarRespuesta } from "../registro.js";
import { barajar } from "./engine.js";

const verde = "#22c55e", rojo = "#ef4444", azul = "#3b82f6", amarillo = "#f59e0b";
const card = "#1e293b", border = "#334155";

const hablarEs = (texto) => {
  try {
    if (!texto || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-CL"; u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch {}
};

const MSG_OK = ["¡Correcto! 🎉", "¡Excelente, explorador! 🧭", "¡Eso es! ⭐", "¡Muy bien! 👏", "¡Crack de la historia! 🏆", "¡Bien ahí! 🙌"];
const MSG_MAL = ["¡Casi! 💪", "Uy, esta era difícil 🤔", "¡No te rindas! 🌟", "Buen intento 🙂"];

const Boton = ({ children, onClick, color = azul, disabled, style }) => (
  <button onClick={onClick} disabled={disabled}
    style={{ background: disabled ? "#334155" : color, color: disabled ? "#64748b" : "white", border: "none", borderRadius: 12, padding: "12px 24px", fontSize: 15, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", ...style }}>
    {children}
  </button>
);

const Estilos = () => (
  <style>{`
    @keyframes h4pop { 0% { transform: scale(.5); opacity: 0 } 60% { transform: scale(1.18); opacity: 1 } 100% { transform: scale(1) } }
    @keyframes h4shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }
    @keyframes h4float { 0% { transform: translateY(8px); opacity: 0 } 40% { opacity: 1 } 100% { transform: translateY(-10px); opacity: 0 } }
  `}</style>
);

export default function HistoriaJuego({ generar, inicial, refuerzo = false, titulo, color = azul, onVolver, textoVolver = "← Volver a actividades" }) {
  const { alumId } = usePermisos();
  const [preguntas, setPreguntas] = useState(() => inicial || generar());
  const [actual, setActual] = useState(0);
  const [aciertos, setAciertos] = useState([]);
  const [respondida, setRespondida] = useState(false);
  const [elegida, setElegida] = useState(null);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [terminado, setTerminado] = useState(false);
  const [pistasVis, setPistasVis] = useState(1);      // ¿Quién soy?: pistas visibles
  const [orden, setOrden] = useState([]);             // Ordena: ids colocados
  const [sel, setSel] = useState(null);               // Parejas: izquierda elegida
  const [hechos, setHechos] = useState([]);           // Parejas: ids ya unidos
  const [errores, setErrores] = useState(0);          // Parejas: intentos fallidos
  const [flash, setFlash] = useState(null);           // Parejas: id con error momentáneo

  const q = preguntas[actual];
  const izq = useMemo(() => (q?.tipo === "une" ? barajar(q.pares) : []), [actual, preguntas]);

  const limpiar = () => { setRespondida(false); setElegida(null); setPistasVis(1); setOrden([]); setSel(null); setHechos([]); setErrores(0); setFlash(null); };
  const reiniciar = () => { setPreguntas(generar()); setActual(0); setAciertos([]); setRacha(0); setMejorRacha(0); setTerminado(false); limpiar(); };
  const siguiente = () => { if (actual < preguntas.length - 1) { setActual(a => a + 1); limpiar(); } else setTerminado(true); };

  const registrar = (ok, resp) => {
    setRespondida(true); setElegida(resp); setAciertos(a => [...a, ok]);
    setRacha(r => { const n = ok ? r + 1 : 0; setMejorRacha(m => Math.max(m, n)); return n; });
    registrarRespuesta({ actividad: q.act, item: q.key, etiqueta: q.etiqueta, correcta: ok, elegida: String(resp).slice(0, 200), refuerzo, alumId });
  };

  const responder = (op) => { if (!respondida) registrar(op === q.correcta, op); };
  const comprobarOrden = () => {
    if (respondida || orden.length !== q.items.length) return;
    const ok = orden.every((id, k) => id === k);
    registrar(ok, orden.map(id => q.items.find(p => p.id === id).t).join(" → "));
  };
  const tocarDerecha = (id) => {
    if (respondida || sel === null || hechos.includes(id)) return;
    if (id === sel) {
      const nuevos = [...hechos, id];
      setHechos(nuevos); setSel(null);
      if (nuevos.length === q.pares.length) registrar(errores === 0, errores === 0 ? "sin errores" : `${errores} ${errores === 1 ? "error" : "errores"}`);
    } else {
      setErrores(e => e + 1); setFlash(id); setSel(null);
      setTimeout(() => setFlash(null), 450);
    }
  };

  if (!preguntas.length) {
    return <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center", color: "#475569" }}>No hay preguntas disponibles.<div style={{ marginTop: 14 }}><Boton color="#334155" onClick={onVolver}>← Volver</Boton></div></div>;
  }

  // ── Resultado ────────────────────────────────────────────────────────────
  if (terminado) {
    const correctas = aciertos.filter(Boolean).length, total = preguntas.length, ratio = correctas / total;
    const c = ratio >= 0.8 ? verde : ratio >= 0.5 ? amarillo : rojo;
    const estrellas = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.4 ? 1 : 0;
    const mensaje = ratio === 1 ? "¡Historiador/a legendario/a! 🏆" : ratio >= 0.8 ? "¡Gran explorador/a! 🎉" : ratio >= 0.5 ? "¡Vas por buen camino! 💪" : "¡Sigue explorando, tú puedes! 📚";
    const falladas = preguntas.filter((_, i) => !aciertos[i]);
    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
        <Estilos />
        <div style={{ background: card, border: `2px solid ${c}`, borderRadius: 16, padding: 24, textAlign: "center" }}>
          <div style={{ fontSize: 40, letterSpacing: 6, marginBottom: 6 }}>
            {[0, 1, 2].map(i => <span key={i} style={{ display: "inline-block", opacity: i < estrellas ? 1 : 0.2, animation: i < estrellas ? `h4pop .5s ease ${i * 0.18}s both` : "none" }}>⭐</span>)}
          </div>
          <div style={{ color: "white", fontSize: 20, fontWeight: 800 }}>{mensaje}</div>
          <div style={{ color: c, fontSize: 48, fontWeight: 900, margin: "8px 0" }}>{correctas}/{total}</div>
          <div style={{ color: "#94a3b8", fontSize: 13, marginBottom: mejorRacha >= 3 ? 6 : 18 }}>respuestas correctas</div>
          {mejorRacha >= 3 && <div style={{ color: amarillo, fontSize: 14, fontWeight: 800, marginBottom: 18 }}>🔥 Mejor racha: {mejorRacha} seguidas</div>}
          {falladas.length > 0 && (
            <div style={{ textAlign: "left", marginBottom: 20 }}>
              <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Para repasar</div>
              {falladas.map(p => (
                <div key={p.key} style={{ padding: "8px 0", borderBottom: `1px solid ${border}` }}>
                  <div style={{ color: "#94a3b8", fontSize: 12.5 }}>{p.enunciado || p.consigna}</div>
                  <div style={{ color: verde, fontWeight: 700, fontSize: 14, marginTop: 2 }}>✓ {p.solucion}</div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            {!refuerzo && <Boton color={color} onClick={reiniciar}>🔄 Jugar de nuevo</Boton>}
            <Boton color="#334155" onClick={onVolver}>← Volver</Boton>
          </div>
        </div>
      </div>
    );
  }

  // ── Pregunta ─────────────────────────────────────────────────────────────
  const ok = respondida && aciertos[actual];
  const ultima = actual >= preguntas.length - 1;
  const libres = q.tipo === "orden" ? q.items.filter(p => !orden.includes(p.id)) : [];
  const colocadas = q.tipo === "orden" ? orden.map(id => q.items.find(p => p.id === id)) : [];

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
      <Estilos />
      <button onClick={onVolver} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 14, padding: 0 }}>{textoVolver}</button>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 10, flexWrap: "wrap" }}>
        <div style={{ color: "#475569", fontSize: 13 }}>{refuerzo ? "🎯 " : ""}{titulo ? `${titulo} · ` : ""}Pregunta {actual + 1} de {preguntas.length}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {racha >= 2 && <span key={racha} style={{ background: "#7c2d12", color: "#fdba74", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 800, animation: "h4pop .35s ease" }}>🔥 racha {racha}</span>}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end", maxWidth: 220 }}>
            {preguntas.map((_, i) => <div key={i} style={{ width: 9, height: 9, borderRadius: "50%", background: aciertos[i] === true ? verde : aciertos[i] === false ? rojo : i === actual ? azul : border }} />)}
          </div>
        </div>
      </div>

      {q.esLectura && (
        <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 14, padding: "12px 16px", marginBottom: 12 }}>
          <div style={{ color: amarillo, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>📖 {q.titulo}</div>
          <div style={{ color: "#e2e8f0", fontSize: 15.5, lineHeight: 1.55 }}>{q.texto}</div>
          <button onClick={() => hablarEs(q.texto)} style={{ marginTop: 6, background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: 13 }}>🔊 Escuchar el texto</button>
        </div>
      )}

      <div style={{ background: card, border: `2px solid ${color}`, borderRadius: 16, padding: "20px 18px", textAlign: "center", marginBottom: 14 }}>
        {q.emoji && <div style={{ fontSize: 54, lineHeight: 1.1, marginBottom: 8 }}>{q.emoji}</div>}
        {q.pistas && (
          <div style={{ textAlign: "left", maxWidth: 420, margin: "0 auto 10px" }}>
            {q.pistas.slice(0, respondida ? q.pistas.length : pistasVis).map((p, i) => (
              <div key={i} style={{ color: "white", fontSize: 18, fontWeight: 600, lineHeight: 1.4, marginBottom: 6, animation: "h4pop .3s ease" }}>🔎 {p}</div>
            ))}
            {!respondida && pistasVis < q.pistas.length && (
              <button onClick={() => setPistasVis(v => v + 1)} style={{ marginTop: 4, background: "#334155", color: "#fde68a", border: "none", borderRadius: 10, padding: "8px 14px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>💡 Otra pista</button>
            )}
          </div>
        )}
        {q.enunciado && <div style={{ color: "white", fontSize: 21, fontWeight: 800, lineHeight: 1.35 }}>{q.enunciado}</div>}
        <div style={{ color: "#94a3b8", fontSize: 14, marginTop: 10 }}>{q.consigna}</div>
      </div>

      {/* Alternativas / Verdadero o falso */}
      {(q.tipo === "mc" || q.tipo === "vf") && (
        <div style={{ display: "flex", flexDirection: q.tipo === "vf" ? "row" : "column", gap: 10, marginBottom: 14 }}>
          {q.opciones.map(op => {
            const esC = op === q.correcta, esE = op === elegida;
            let bg = card, bd = border;
            if (respondida && esC) { bg = "#14532d"; bd = verde; } else if (respondida && esE) { bg = "#7f1d1d"; bd = rojo; }
            return (
              <button key={op} onClick={() => responder(op)} disabled={respondida}
                style={{ flex: q.tipo === "vf" ? 1 : undefined, background: bg, border: `2px solid ${bd}`, borderRadius: 12, padding: "14px 16px", color: "white", fontSize: q.tipo === "vf" ? 19 : 17, fontWeight: 700, textAlign: q.tipo === "vf" ? "center" : "left", cursor: respondida ? "default" : "pointer", display: "flex", justifyContent: q.tipo === "vf" ? "center" : "space-between", alignItems: "center", gap: 8 }}>
                <span>{q.tipo === "vf" ? (op === "Verdadero" ? "✅ " : "❌ ") : ""}{op}</span>
                {respondida && esC && q.tipo !== "vf" && <span style={{ color: verde, fontWeight: 800 }}>✓</span>}
                {respondida && esE && !esC && q.tipo !== "vf" && <span style={{ color: rojo, fontWeight: 800 }}>✗</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Une las parejas */}
      {q.tipo === "une" && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ color: "#64748b", fontSize: 13, textAlign: "center", marginBottom: 8 }}>
            {respondida ? "" : sel === null ? "👆 Toca una tarjeta de la izquierda…" : "👉 …y ahora su pareja en la derecha"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {izq.map(p => {
                const hecho = hechos.includes(p.id), elegidaIzq = sel === p.id;
                return (
                  <button key={p.id} onClick={() => !respondida && !hecho && setSel(p.id)} disabled={hecho || respondida}
                    style={{ background: hecho ? "#14532d" : elegidaIzq ? "#1d4ed8" : card, border: `2px solid ${hecho ? verde : elegidaIzq ? azul : border}`, borderRadius: 12, padding: "12px 10px", color: "white", fontSize: 15, fontWeight: 700, cursor: hecho || respondida ? "default" : "pointer", minHeight: 52 }}>{hecho ? "✓ " : ""}{p.a}</button>
                );
              })}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {q.derecha.map(p => {
                const hecho = hechos.includes(p.id), mal = flash === p.id;
                return (
                  <button key={p.id} onClick={() => tocarDerecha(p.id)} disabled={hecho || respondida}
                    style={{ background: hecho ? "#14532d" : mal ? "#7f1d1d" : card, border: `2px solid ${hecho ? verde : mal ? rojo : border}`, borderRadius: 12, padding: "12px 10px", color: "white", fontSize: 14, fontWeight: 600, cursor: hecho || respondida ? "default" : sel === null ? "not-allowed" : "pointer", minHeight: 52, animation: mal ? "h4shake .35s" : "none" }}>{hecho ? "✓ " : ""}{p.b}</button>
                );
              })}
            </div>
          </div>
          {errores > 0 && !respondida && <div style={{ color: "#f87171", fontSize: 13, textAlign: "center", marginTop: 8 }}>Intentos fallidos: {errores}. ¡Sigue probando!</div>}
        </div>
      )}

      {/* Ordena la secuencia */}
      {q.tipo === "orden" && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ background: "#0f172a", border: `2px dashed ${respondida ? (ok ? verde : rojo) : border}`, borderRadius: 12, padding: 10, minHeight: 62, display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {colocadas.length === 0 && <span style={{ color: "#475569", fontSize: 14 }}>Toca las tarjetas en el orden correcto…</span>}
            {colocadas.map((p, k) => (
              <button key={p.id} disabled={respondida} onClick={() => setOrden(o => o.filter(x => x !== p.id))}
                style={{ background: respondida ? (ok ? "#14532d" : "#7f1d1d") : azul, color: "white", border: "none", borderRadius: 10, padding: "10px 14px", fontSize: 15, fontWeight: 700, textAlign: "left", cursor: respondida ? "default" : "pointer" }}>{k + 1}. {p.t}</button>
            ))}
          </div>
          {!respondida && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
                {libres.map(p => (
                  <button key={p.id} onClick={() => setOrden(o => [...o, p.id])}
                    style={{ background: card, color: "white", border: `2px solid ${border}`, borderRadius: 10, padding: "10px 14px", fontSize: 15, fontWeight: 600, textAlign: "left", cursor: "pointer" }}>{p.t}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <Boton color={verde} disabled={orden.length !== q.items.length} onClick={comprobarOrden} style={{ flex: 1 }}>✓ Comprobar</Boton>
                <Boton color="#334155" disabled={orden.length === 0} onClick={() => setOrden([])} style={{ padding: "12px 16px" }}>↺ Borrar</Boton>
              </div>
            </>
          )}
        </div>
      )}

      {/* Resultado de la pregunta */}
      {respondida && (
        <div style={{ background: card, border: `2px solid ${ok ? verde : amarillo}`, borderRadius: 14, padding: "14px 16px", position: "relative" }}>
          {ok && racha >= 3 && <div style={{ position: "absolute", top: -14, right: 14, fontSize: 22, animation: "h4float 1.2s ease" }}>🎉✨🎊</div>}
          <div style={{ color: ok ? verde : "#fca5a5", fontWeight: 800, fontSize: 16, marginBottom: 6, animation: "h4pop .35s ease" }}>{ok ? MSG_OK[(actual * 5 + 1) % MSG_OK.length] : MSG_MAL[(actual * 3 + 2) % MSG_MAL.length]}</div>
          {!ok && q.tipo !== "une" && q.tipo !== "orden" && <div style={{ color: "#e2e8f0", fontSize: 15, marginBottom: 6 }}>La respuesta era: <b style={{ color: verde }}>{q.correcta}</b></div>}
          {!ok && q.tipo === "orden" && <div style={{ color: "#e2e8f0", fontSize: 15, marginBottom: 6 }}>El orden correcto es: {q.items.map((p, k) => <div key={p.id} style={{ color: verde, fontWeight: 700, marginTop: 4 }}>{k + 1}. {p.t}</div>)}</div>}
          {!ok && q.tipo === "une" && <div style={{ color: "#e2e8f0", fontSize: 15, marginBottom: 6 }}>Las parejas correctas:{q.pares.map(p => <div key={p.id} style={{ color: verde, fontWeight: 700, marginTop: 4 }}>{p.a} → {p.b}</div>)}</div>}
          {q.explicacion && <div style={{ color: "#cbd5e1", fontSize: 14, marginBottom: 6 }}>💡 {q.explicacion}</div>}
          {q.tipo === "une" && ok && <div style={{ color: "#cbd5e1", fontSize: 14, marginBottom: 6 }}>¡Todas las parejas sin ningún error!</div>}
          <Boton color={ok ? verde : azul} onClick={siguiente} style={{ width: "100%", marginTop: 6 }}>{ultima ? "Ver mi resultado 🏁" : "Siguiente →"}</Boton>
        </div>
      )}
    </div>
  );
}
