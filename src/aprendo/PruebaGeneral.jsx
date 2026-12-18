import { useEffect, useRef, useState } from "react";
import { usePermisos } from "./permisos.js";
import { registrarRespuesta } from "./registro.js";

// Motor de "Prueba general": preguntas de alternativas tomadas al azar de todas las unidades de una asignatura.
// Cada pregunta: { key, modo, etiqueta, correcta, malas, explicacion, solucion, pasos?, opGrande? } (formato de Divisiones, Ecuaciones y Plantas).
// generar(): devuelve las preguntas · cuerpo(q, respondida): dibuja el enunciado y las imágenes de esa pregunta.
const verde = "#22c55e", rojo = "#ef4444", naranja = "#f59e0b";
const card = "#1e293b", border = "#334155";
const ESPERA_OK = 1500;

const barajar = (arr) => {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
export const conOpciones = (q) => ({ ...q, opciones: barajar([q.correcta, ...q.malas]) });

const Boton = ({ children, onClick, color, style }) => (
  <button onClick={onClick} style={{ background: color, color: "white", border: "none", borderRadius: 12, padding: "12px 24px", fontSize: 15, fontWeight: 700, cursor: "pointer", ...style }}>{children}</button>
);

export default function PruebaGeneral({ actividad, titulo, emoji, color, aviso, generar, cuerpo, onVolver }) {
  const { alumId } = usePermisos();
  const [fase, setFase] = useState("inicio");   // inicio | juego | resultado
  const [preguntas, setPreguntas] = useState([]);
  const [actual, setActual] = useState(0);
  const [elegida, setElegida] = useState(null);
  const [aciertos, setAciertos] = useState([]);
  const refPasos = useRef(null);

  const empezar = () => { const qs = generar().filter(Boolean); if (!qs.length) return; setPreguntas(qs); setActual(0); setElegida(null); setAciertos([]); setFase("juego"); };

  const responder = (op) => {
    if (elegida !== null) return;
    const q = preguntas[actual], ok = op === q.correcta;
    setElegida(op); setAciertos(a => [...a, ok]);
    registrarRespuesta({ actividad, item: q.key, etiqueta: q.etiqueta, correcta: ok, elegida: op, alumId });
  };
  const avanzar = () => { if (actual < preguntas.length - 1) { setActual(a => a + 1); setElegida(null); } else setFase("resultado"); };

  // Si acierta pasa sola; si se equivoca se queda para leer la resolución
  useEffect(() => {
    if (fase !== "juego" || elegida === null) return;
    if (elegida !== preguntas[actual].correcta) {
      const t = setTimeout(() => refPasos.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 150);
      return () => clearTimeout(t);
    }
    const t = setTimeout(avanzar, ESPERA_OK);
    return () => clearTimeout(t);
  }, [elegida, fase, actual]);

  const Volver = ({ onClick, texto }) => <button onClick={onClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 14, padding: 0 }}>{texto}</button>;

  if (fase === "inicio") {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
        <Volver onClick={onVolver} texto="← Volver" />
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div style={{ fontSize: 40, marginBottom: 6 }}>{emoji}</div>
          <div style={{ color: "#0f172a", fontSize: 20, fontWeight: 800 }}>{titulo}</div>
          <div style={{ color: "#475569", fontSize: 13, marginTop: 4 }}>Preguntas al azar de todas las unidades vistas</div>
        </div>
        <div style={{ background: card, border: `2px solid ${color}`, borderRadius: 14, padding: "14px 16px", marginBottom: 18, color: "white", fontSize: 15, lineHeight: 1.5 }}>{aviso}</div>
        <div style={{ textAlign: "center" }}><Boton color={verde} onClick={empezar} style={{ padding: "16px 40px", fontSize: 18, width: "100%", maxWidth: 420 }}>▶ Empezar la prueba</Boton></div>
      </div>
    );
  }

  if (fase === "resultado") {
    const correctas = aciertos.filter(Boolean).length, total = preguntas.length, ratio = correctas / total;
    const c = ratio >= 0.8 ? verde : ratio >= 0.5 ? naranja : rojo;
    const mensaje = ratio === 1 ? "¡Perfecto! 🏆" : ratio >= 0.8 ? "¡Muy bien! 🎉" : ratio >= 0.5 ? "¡Buen intento! 💪" : "¡Sigue practicando! 📚";
    const falladas = preguntas.filter((_, i) => !aciertos[i]);
    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
        <div style={{ background: card, border: `2px solid ${c}`, borderRadius: 16, padding: 24, textAlign: "center" }}>
          <div style={{ color: "white", fontSize: 20, fontWeight: 800 }}>{mensaje}</div>
          <div style={{ color: c, fontSize: 48, fontWeight: 900, margin: "8px 0" }}>{correctas}/{total}</div>
          <div style={{ color: "#94a3b8", fontSize: 13, marginBottom: 18 }}>respuestas correctas</div>
          {falladas.length > 0 && (
            <div style={{ textAlign: "left", marginBottom: 20 }}>
              <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Para repasar</div>
              {falladas.map(q => (
                <div key={q.key} style={{ padding: "8px 0", borderBottom: `1px solid ${border}` }}>
                  <div style={{ color: "#94a3b8", fontSize: 13, whiteSpace: "pre-line" }}>{q.etiqueta}</div>
                  <div style={{ color: verde, fontWeight: 700, fontSize: 14 }}>✓ {q.solucion}</div>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Boton color={color} onClick={empezar}>🔄 Otra prueba</Boton>
            <Boton color="#334155" onClick={onVolver}>← Volver</Boton>
          </div>
        </div>
      </div>
    );
  }

  const q = preguntas[actual], respondida = elegida !== null, acerto = respondida && elegida === q.correcta;
  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
      <Volver onClick={() => setFase("inicio")} texto="← Salir de la prueba" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}>
        <div style={{ color: "#475569", fontSize: 13 }}>Pregunta {actual + 1} de {preguntas.length}</div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end", maxWidth: 260 }}>
          {preguntas.map((_, i) => <div key={i} style={{ width: 9, height: 9, borderRadius: "50%", background: aciertos[i] === true ? verde : aciertos[i] === false ? rojo : i === actual ? color : border }} />)}
        </div>
      </div>

      {cuerpo(q, respondida)}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
        {q.opciones.map(op => {
          const esC = op === q.correcta, esE = op === elegida;
          let bg = card, bd = border;
          if (respondida && esC) { bg = "#14532d"; bd = verde; } else if (respondida && esE) { bg = "#7f1d1d"; bd = rojo; }
          return (
            <button key={op} onClick={() => responder(op)} disabled={respondida}
              style={{ background: bg, border: `2px solid ${bd}`, borderRadius: 12, padding: q.opGrande ? "8px 16px" : "14px 16px", color: "white", fontSize: q.opGrande ? 30 : 18, fontWeight: 700, textAlign: "left", cursor: respondida ? "default" : "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span>{op}</span>
              {respondida && esC && <span style={{ color: verde, fontWeight: 800, fontSize: 18 }}>✓</span>}
              {respondida && esE && !esC && <span style={{ color: rojo, fontWeight: 800, fontSize: 18 }}>✗</span>}
            </button>
          );
        })}
      </div>

      {respondida && acerto && (
        <div style={{ textAlign: "center", minHeight: 96 }}>
          <div style={{ color: verde, fontWeight: 700, fontSize: 15 }}>¡Correcto! 🎉</div>
          <div style={{ color: "#475569", fontSize: 13, marginTop: 4, lineHeight: 1.4 }}>{q.explicacion}</div>
        </div>
      )}
      {respondida && !acerto && (
        <div ref={refPasos} style={{ background: card, border: `2px solid ${naranja}`, borderRadius: 14, padding: "14px 16px", marginBottom: 12 }}>
          <div style={{ color: rojo, fontWeight: 800, fontSize: 15 }}>Todavía no 🙂 · la respuesta correcta es <span style={{ color: verde }}>{q.correcta}</span></div>
          <div style={{ color: naranja, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, margin: "12px 0 8px" }}>📝 Así se resuelve</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {(q.pasos || [q.explicacion]).map((paso, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <div style={{ flex: "0 0 24px", height: 24, borderRadius: "50%", background: naranja, color: "#1e293b", fontWeight: 900, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}>{i + 1}</div>
                <div style={{ color: "white", fontSize: 14.5, lineHeight: 1.5 }}>{paso}</div>
              </div>
            ))}
          </div>
          <Boton color={verde} onClick={avanzar} style={{ width: "100%", marginTop: 12, padding: "14px 20px", fontSize: 16 }}>
            {actual < preguntas.length - 1 ? "Entendido, siguiente →" : "Entendido, ver resultado →"}
          </Boton>
        </div>
      )}
    </div>
  );
}
