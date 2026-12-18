import PruebaGeneral, { conOpciones } from "../PruebaGeneral.jsx";
import { construir as construirDiv, clavesDe as clavesDiv, MODOS as MODOS_DIV } from "./divisionData.js";
import { construir as construirEp, clavesDe as clavesEp, MODOS as MODOS_EP } from "./ecuacionesData.js";
import { Visual as VisualDiv, Problema } from "./DivisionJuego.jsx";
import { Balanza, Secuencia, FilaFiguras } from "./Visuales.jsx";

// Prueba general de Matemáticas (3° Básico): mezcla Divisiones + Ecuaciones y Patrones.
const card = "#1e293b";
const barajar = (arr) => { const r = [...arr]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// Cantidad de preguntas por tema (suma 20)
const CUOTAS = [
  ["div", "resta", 1], ["div", "reparto", 2], ["div", "tablas", 2], ["div", "familias", 2], ["div", "problemas", 1],
  ["ep", "eq_incognita", 2], ["ep", "eq_balanza", 1], ["ep", "eq_comprobar", 2], ["ep", "eq_figuras", 1], ["ep", "eq_problemas", 2], ["ep", "eq_plantea", 1],
  ["ep", "pa_secuencia", 1], ["ep", "pa_regla", 1], ["ep", "pa_figuras", 1],
];

const generar = () => barajar(CUOTAS.flatMap(([src, modo, n]) => {
  const claves = barajar(src === "div" ? clavesDiv(modo) : clavesEp(modo)).slice(0, n + 2);
  return claves.map(k => src === "div" ? construirDiv(k) : construirEp(k)).filter(Boolean).slice(0, n).map(conOpciones);
}));

const cuerpo = (q, respondida) => {
  const esDiv = q.key.startsWith("d:");
  const m = (esDiv ? MODOS_DIV : MODOS_EP).find(x => x.id === q.modo);
  const v = q.visual;
  const prob = esDiv ? q.modo === "problemas" : q.estilo === "problema";
  return (
    <div style={{ background: card, border: `2px solid ${m?.color || "#3b82f6"}`, borderRadius: 16, padding: "18px 18px", marginBottom: 14 }}>
      <div style={{ color: m?.color, fontSize: 12, fontWeight: 700, marginBottom: 8 }}>{esDiv ? "Divisiones" : "Ecuaciones y Patrones"} · {m?.emoji} {m?.label}</div>
      {prob ? (
        <div style={{ color: "white", fontSize: 17, fontWeight: 600, lineHeight: 1.45 }}><Problema texto={q.enunciado} /></div>
      ) : (
        <div style={{ color: "white", fontSize: !esDiv && q.estilo === "ecuacion" ? 28 : esDiv ? 24 : 19, fontWeight: 800, lineHeight: 1.4, textAlign: "center", whiteSpace: "pre-line" }}>{q.enunciado}</div>
      )}
      {q.sub && <div style={{ color: "#94a3b8", fontSize: 14, marginTop: 8, textAlign: prob ? "left" : "center" }}>{q.sub}</div>}
      {esDiv && <VisualDiv v={v} revelar={respondida} />}
      {!esDiv && v?.tipo === "balanza" && <Balanza izq={v.izq} der={v.der} x={v.x} revelar={respondida} />}
      {!esDiv && v?.tipo === "seq" && <Secuencia terms={v.terms} hueco={v.hueco} revelar={respondida} />}
      {!esDiv && v?.tipo === "fig" && <FilaFiguras items={v.items} siguiente={q.correcta} revelar={respondida} />}
    </div>
  );
};

export default function MateGeneral({ onVolver }) {
  return <PruebaGeneral actividad="mate.general" titulo="Prueba general de Matemáticas" emoji="🎓" color="#ef4444" generar={generar} cuerpo={cuerpo} onVolver={onVolver}
    aviso="20 preguntas al azar de Divisiones y de Ecuaciones y Patrones. Ten a mano tu cuaderno u hoja y lápiz: calcula ahí y elige la alternativa correcta. Si aciertas pasas sola a la siguiente; si te equivocas verás cómo se resuelve." />;
}
