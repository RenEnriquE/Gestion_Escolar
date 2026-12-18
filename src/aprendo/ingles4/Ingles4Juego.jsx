import { useEffect, useMemo, useRef, useState } from "react";
import { avanzarSolo } from "../ingles/autoAvance.js";
import { usePermisos } from "../permisos.js";
import { registrarRespuesta } from "../registro.js";
import { coincide, norm } from "./engine.js";

const verde = "#22c55e", rojo = "#ef4444", azul = "#3b82f6", amarillo = "#f59e0b";
const card = "#1e293b", border = "#334155";

export const hablar = (texto) => {
  try {
    if (!texto || !("speechSynthesis" in window)) return false;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "en-US"; u.rate = 0.85;
    window.speechSynthesis.speak(u);
    return true;
  } catch { return false; }
};

const Boton = ({ children, onClick, color = azul, disabled, style }) => (
  <button onClick={onClick} disabled={disabled}
    style={{ background: disabled ? "#334155" : color, color: disabled ? "#64748b" : "white", border: "none", borderRadius: 12, padding: "12px 24px", fontSize: 15, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", ...style }}>
    {children}
  </button>
);

const Volver = ({ onClick, texto }) => (
  <button onClick={onClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 14, padding: 0 }}>{texto}</button>
);

// Pista: primera letra de cada palabra y rayitas por las demás
const pista = (txt) => txt.split(" ").map(w => (w[0] || "") + " " + "_ ".repeat(Math.max(0, w.length - 1)).trim()).join("   ");

// Respuesta correcta con las letras que cambian destacadas (subsecuencia común más larga con lo escrito)
const Comparar = ({ correcta, escrito }) => {
  const c = Array.from(correcta);
  const e = Array.from(escrito.toLowerCase().replace(/[’‘`´]/g, "'"));
  const n = c.length, m = e.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = c[i].toLowerCase() === e[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (c[i].toLowerCase() === e[j]) { ok[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return (
    <span style={{ fontWeight: 800, fontSize: 20, letterSpacing: 0.5 }}>
      {c.map((ch, i) => {
        const bien = ok[i] || !/[a-z0-9']/i.test(ch);
        return <span key={i} style={{ color: bien ? verde : amarillo, textDecoration: bien ? "none" : "underline" }}>{ch}</span>;
      })}
    </span>
  );
};

// Motor de práctica de Inglés 4°. Preguntas: { tipo: "mc" | "escribe" | "ordena", key, act, ... } (ver engine.js)
export default function Ingles4Juego({ generar, inicial, refuerzo = false, titulo, color = azul, onVolver, textoVolver = "← Volver a actividades" }) {
  const { alumId } = usePermisos();
  const [preguntas, setPreguntas] = useState(() => inicial || generar());
  const [actual, setActual] = useState(0);
  const [aciertos, setAciertos] = useState([]);
  const [respondida, setRespondida] = useState(false);
  const [elegida, setElegida] = useState(null);     // mc: opción · escribe/ordena: lo escrito
  const [texto, setTexto] = useState("");
  const [orden, setOrden] = useState([]);           // ids de palabras colocadas
  const [verPista, setVerPista] = useState(false);
  const [terminado, setTerminado] = useState(false);
  const inputRef = useRef(null);
  const cancelRef = useRef(null);

  const q = preguntas[actual];

  const reiniciar = () => {
    setPreguntas(generar()); setActual(0); setAciertos([]); setRespondida(false); setElegida(null);
    setTexto(""); setOrden([]); setVerPista(false); setTerminado(false);
  };

  const siguiente = () => {
    if (actual < preguntas.length - 1) {
      setActual(a => a + 1); setRespondida(false); setElegida(null); setTexto(""); setOrden([]); setVerPista(false);
    } else setTerminado(true);
  };

  const registrar = (ok, resp) => {
    setRespondida(true); setElegida(resp); setAciertos(a => [...a, ok]);
    registrarRespuesta({ actividad: q.act, item: q.key, etiqueta: q.etiqueta, correcta: ok, elegida: String(resp).slice(0, 200), refuerzo, alumId });
  };

  const responderMC = (op) => { if (!respondida) registrar(op === q.correcta, op); };
  const comprobarTexto = () => { if (!respondida && texto.trim()) registrar(coincide(texto, q.aceptadas), texto.trim()); };
  const comprobarOrden = () => {
    if (respondida || orden.length !== q.palabras.length) return;
    const frase = orden.map(id => q.palabras.find(p => p.id === id).t).join(" ");
    registrar(coincide(frase, q.aceptadas), frase);
  };

  // Al responder: se lee la frase. Si acertó (o es de alternativas) pasa sola; si falló al escribir, se queda para comparar.
  const ok = respondida && aciertos[actual];
  useEffect(() => {
    if (!respondida || terminado) return;
    if (q.tipo === "mc" || ok) {
      cancelRef.current = avanzarSolo(q.habla, ok, siguiente);
      return () => { cancelRef.current?.(); cancelRef.current = null; };
    }
    hablar(q.habla);
  }, [respondida]);

  useEffect(() => { if (q?.tipo === "escribe") setTimeout(() => inputRef.current?.focus(), 80); }, [actual, terminado]);
  // Dictado: leer la palabra al aparecer la pregunta
  useEffect(() => { if (q?.escucha && !terminado) { const t = setTimeout(() => hablar(q.habla), 350); return () => clearTimeout(t); } }, [actual, terminado]);

  const saltar = () => { cancelRef.current?.(); cancelRef.current = null; siguiente(); };

  if (!preguntas.length) {
    return <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center", color: "#475569" }}>No hay preguntas disponibles.<div style={{ marginTop: 14 }}><Boton color="#334155" onClick={onVolver}>← Volver</Boton></div></div>;
  }

  // ── Resultado ────────────────────────────────────────────────────────────
  if (terminado) {
    const correctas = aciertos.filter(Boolean).length, total = preguntas.length, ratio = correctas / total;
    const c = ratio >= 0.8 ? verde : ratio >= 0.5 ? amarillo : rojo;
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
              {falladas.map(p => (
                <div key={p.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: `1px solid ${border}` }}>
                  <span style={{ fontSize: 22, width: 28, textAlign: "center" }}>{p.emoji || "📝"}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "#94a3b8", fontSize: 12.5 }}>{p.etiqueta}</div>
                    <div style={{ color: verde, fontWeight: 700, fontSize: 14 }}>✓ {p.solucion}</div>
                  </div>
                  <button onClick={() => hablar(p.habla)} title="Escuchar" style={{ background: "none", border: "none", cursor: "pointer", fontSize: 18 }}>🔊</button>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            {!refuerzo && <Boton color={color} onClick={reiniciar}>🔄 Practicar de nuevo</Boton>}
            <Boton color="#334155" onClick={onVolver}>← Volver</Boton>
          </div>
        </div>
      </div>
    );
  }

  // ── Pregunta ─────────────────────────────────────────────────────────────
  const colorHueco = respondida ? (ok ? verde : rojo) : amarillo;
  const renderLinea = (linea, i) => {
    if (!linea.includes("___")) return <div key={i}>{linea}</div>;
    const [a, b] = linea.split("___");
    const relleno = respondida ? (ok ? q.correcta : elegida) : "";
    return (
      <div key={i}>
        <span>{a}</span>
        <span style={{ display: "inline-block", minWidth: 90, borderBottom: `3px solid ${colorHueco}`, color: respondida ? colorHueco : "transparent", padding: "0 6px", textAlign: "center" }}>{respondida ? relleno : "___"}</span>
        <span>{b}</span>
      </div>
    );
  };

  const colocadas = orden.map(id => q.palabras?.find(p => p.id === id)).filter(Boolean);
  const libres = (q.palabras || []).filter(p => !orden.includes(p.id));
  const esTexto = q.tipo === "escribe";

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "4px 0" }}>
      <Volver onClick={onVolver} texto={textoVolver} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}>
        <div style={{ color: "#475569", fontSize: 13 }}>{refuerzo ? "🎯 " : ""}{titulo ? `${titulo} · ` : ""}Pregunta {actual + 1} de {preguntas.length}</div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end", maxWidth: 240 }}>
          {preguntas.map((_, i) => <div key={i} style={{ width: 9, height: 9, borderRadius: "50%", background: aciertos[i] === true ? verde : aciertos[i] === false ? rojo : i === actual ? color : border }} />)}
        </div>
      </div>

      {q.esLectura && (
        <div style={{ background: "#0f172a", border: `1px solid ${border}`, borderRadius: 14, padding: "12px 16px", marginBottom: 12 }}>
          <div style={{ color: amarillo, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>📖 {q.titulo}</div>
          <div style={{ color: "#e2e8f0", fontSize: 15.5, lineHeight: 1.55 }}>{q.texto}</div>
          <button onClick={() => hablar(q.texto)} style={{ marginTop: 6, background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: 13 }}>🔊 Escuchar el texto</button>
        </div>
      )}
      {!q.esLectura && q.texto && (
        <div style={{ background: "#0f172a", border: `1px solid ${border}`, borderRadius: 14, padding: "10px 16px", marginBottom: 12, color: "#e2e8f0", fontSize: 15.5, lineHeight: 1.5 }}>
          <span style={{ color: amarillo, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1 }}>Read · </span>{q.texto}
        </div>
      )}

      <div style={{ background: card, border: `2px solid ${color}`, borderRadius: 16, padding: "18px 16px", textAlign: "center", marginBottom: 14 }}>
        {q.emoji && !q.escucha && <div style={{ fontSize: 58, lineHeight: 1.1, marginBottom: 6 }}>{q.emoji}</div>}
        {q.escucha && (
          <button onClick={() => hablar(q.habla)} style={{ background: "#0f172a", border: `2px solid ${color}`, borderRadius: 50, width: 76, height: 76, cursor: "pointer", fontSize: 34, marginBottom: 6 }}>🔊</button>
        )}
        {q.caption && <div style={{ color: "#94a3b8", fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>{q.caption}</div>}
        {q.lineas ? (
          <div style={{ color: "white", fontSize: 24, fontWeight: 800, lineHeight: 1.4 }}>{q.lineas.map(renderLinea)}</div>
        ) : q.enunciado ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <div style={{ color: "white", fontSize: q.grande ? 30 : 21, fontWeight: q.grande ? 900 : 800, lineHeight: 1.3 }}>{q.enunciado}</div>
            {q.grande && q.tipo === "mc" && /^[\x20-\x7E]+$/.test(q.enunciado) && <button onClick={() => hablar(q.habla)} title="Escuchar" style={{ background: "none", border: "none", cursor: "pointer", fontSize: 24 }}>🔊</button>}
          </div>
        ) : null}
        <div style={{ color: "#94a3b8", fontSize: 14, marginTop: 10 }}>{q.consigna}</div>
        {q.pistaEs && !q.escucha && esTexto === false && q.tipo === "ordena" && <div style={{ color: "#cbd5e1", fontSize: 14, marginTop: 8 }}>🇪🇸 {q.pistaEs}</div>}
        {q.pistaEs && q.escucha && <div style={{ color: "#64748b", fontSize: 12.5, marginTop: 6 }}>(significa: {respondida ? q.pistaEs : "• • •"})</div>}
        {q.pistaEs && q.tipo === "escribe" && q.lineas && <div style={{ color: "#cbd5e1", fontSize: 14, marginTop: 8 }}>🇪🇸 {q.pistaEs}</div>}
      </div>

      {/* Alternativas */}
      {q.tipo === "mc" && (
        <div style={{ display: "flex", flexDirection: q.fijo ? "row" : "column", gap: 10, marginBottom: 14 }}>
          {q.opciones.map(op => {
            const esC = op === q.correcta, esE = op === elegida;
            let bg = card, bd = border;
            if (respondida && esC) { bg = "#14532d"; bd = verde; } else if (respondida && esE) { bg = "#7f1d1d"; bd = rojo; }
            return (
              <button key={op} onClick={() => responderMC(op)} disabled={respondida}
                style={{ flex: q.fijo ? 1 : undefined, background: bg, border: `2px solid ${bd}`, borderRadius: 12, padding: "14px 16px", color: "white", fontSize: 18, fontWeight: 600, textAlign: q.fijo ? "center" : "left", cursor: respondida ? "default" : "pointer", display: "flex", justifyContent: q.fijo ? "center" : "space-between", alignItems: "center", gap: 8 }}>
                <span>{op}</span>
                {respondida && esC && <span style={{ color: verde, fontWeight: 800 }}>✓</span>}
                {respondida && esE && !esC && <span style={{ color: rojo, fontWeight: 800 }}>✗</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Escribir */}
      {esTexto && (
        <div style={{ marginBottom: 14 }}>
          <input ref={inputRef} value={texto} onChange={e => setTexto(e.target.value)} disabled={respondida}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); respondida ? (!ok && saltar()) : comprobarTexto(); } }}
            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="Escribe aquí…"
            style={{ width: "100%", boxSizing: "border-box", background: respondida ? (ok ? "#14532d" : "#7f1d1d") : "#0f172a", border: `2px solid ${respondida ? (ok ? verde : rojo) : border}`, borderRadius: 12, padding: "14px 16px", color: "white", fontSize: 20, fontWeight: 600, outline: "none" }} />
          {!respondida && (
            <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
              <Boton color={verde} disabled={!texto.trim()} onClick={comprobarTexto} style={{ flex: 1, minWidth: 140 }}>✓ Comprobar</Boton>
              <Boton color="#334155" onClick={() => setVerPista(true)} style={{ padding: "12px 16px" }}>💡 Pista</Boton>
            </div>
          )}
          {verPista && !respondida && <div style={{ marginTop: 10, color: amarillo, fontSize: 20, fontWeight: 800, letterSpacing: 1, textAlign: "center", fontFamily: "monospace", wordBreak: "break-word" }}>{pista(q.aceptadas[0])}</div>}
        </div>
      )}

      {/* Ordenar palabras */}
      {q.tipo === "ordena" && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ minHeight: 62, background: "#0f172a", border: `2px dashed ${respondida ? (ok ? verde : rojo) : border}`, borderRadius: 12, padding: 10, display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {colocadas.length === 0 && <span style={{ color: "#475569", fontSize: 14 }}>Toca las palabras en orden…</span>}
            {colocadas.map(p => (
              <button key={p.id} disabled={respondida} onClick={() => setOrden(o => o.filter(x => x !== p.id))}
                style={{ background: respondida ? (ok ? "#14532d" : "#7f1d1d") : azul, color: "white", border: "none", borderRadius: 10, padding: "10px 14px", fontSize: 18, fontWeight: 700, cursor: respondida ? "default" : "pointer" }}>{p.t}</button>
            ))}
          </div>
          {!respondida && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, minHeight: 50 }}>
                {libres.map(p => (
                  <button key={p.id} onClick={() => setOrden(o => [...o, p.id])}
                    style={{ background: card, color: "white", border: `2px solid ${border}`, borderRadius: 10, padding: "10px 14px", fontSize: 18, fontWeight: 700, cursor: "pointer" }}>{p.t}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <Boton color={verde} disabled={orden.length !== q.palabras.length} onClick={comprobarOrden} style={{ flex: 1 }}>✓ Comprobar</Boton>
                <Boton color="#334155" disabled={orden.length === 0} onClick={() => setOrden([])} style={{ padding: "12px 16px" }}>↺ Borrar</Boton>
              </div>
            </>
          )}
        </div>
      )}

      {/* Resultado de la pregunta */}
      {respondida && ok && (
        <div style={{ textAlign: "center" }}>
          <div style={{ color: verde, fontWeight: 700, marginBottom: 4 }}>¡Correcto! 🎉</div>
          {q.explicacion && <div style={{ color: "#475569", fontSize: 13, marginBottom: 8 }}>{q.explicacion}</div>}
          <div style={{ color: "#475569", fontSize: 13, marginBottom: 8 }}>🔊 Escucha la frase… pasamos sola a la siguiente</div>
          <button onClick={saltar} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 13, textDecoration: "underline" }}>{actual < preguntas.length - 1 ? "Continuar ahora →" : "Ver resultado →"}</button>
        </div>
      )}
      {respondida && !ok && q.tipo === "mc" && (
        <div style={{ textAlign: "center" }}>
          <div style={{ color: rojo, fontWeight: 700, marginBottom: 4 }}>Era: {q.correcta}</div>
          {q.explicacion && <div style={{ color: "#475569", fontSize: 13, marginBottom: 8 }}>{q.explicacion}</div>}
          <button onClick={saltar} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 13, textDecoration: "underline" }}>{actual < preguntas.length - 1 ? "Continuar ahora →" : "Ver resultado →"}</button>
        </div>
      )}
      {respondida && !ok && q.tipo !== "mc" && (
        <div style={{ background: card, border: `2px solid ${amarillo}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ color: rojo, fontWeight: 800, fontSize: 15, marginBottom: 8 }}>Todavía no 🙂 · compara con la respuesta correcta</div>
          <div style={{ color: "#94a3b8", fontSize: 12, marginBottom: 2 }}>Tú escribiste:</div>
          <div style={{ color: "#fca5a5", fontSize: 18, marginBottom: 10, wordBreak: "break-word" }}>{elegida}</div>
          <div style={{ color: "#94a3b8", fontSize: 12, marginBottom: 2 }}>Correcto (las letras en amarillo son las que cambian):</div>
          <div style={{ wordBreak: "break-word" }}>{q.tipo === "ordena" ? <span style={{ color: verde, fontWeight: 800, fontSize: 20 }}>{q.solucion}</span> : <Comparar correcta={q.solucion} escrito={String(elegida)} />}</div>
          {q.explicacion && <div style={{ color: "#cbd5e1", fontSize: 13.5, marginTop: 8 }}>🇪🇸 {q.explicacion}</div>}
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <Boton color="#334155" onClick={() => hablar(q.habla)} style={{ padding: "12px 16px" }}>🔊 Escuchar</Boton>
            <Boton color={verde} onClick={saltar} style={{ flex: 1 }}>{actual < preguntas.length - 1 ? "Entendido, siguiente →" : "Entendido, ver resultado →"}</Boton>
          </div>
        </div>
      )}
    </div>
  );
}
