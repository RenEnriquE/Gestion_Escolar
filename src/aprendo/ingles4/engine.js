// Motor de preguntas de Inglés 4° Básico. Cada pregunta se identifica con una clave estable
//   i4:<unidad>:<tipo>:<id>
// tipo: v vocabulario (alternativas) · w escribir palabra · s oración (alternativas) · c oración (escribir)
//       o ordenar palabras · a responder escribiendo · r lectura (alternativas, V/F o escribir)
import u1 from "./u1.js";
import u2 from "./u2.js";
import u3 from "./u3.js";
import u4 from "./u4.js";
import u5 from "./u5.js";
import u6 from "./u6.js";

export const UNIDADES = [u1, u2, u3, u4, u5, u6];
export const unidad = (id) => UNIDADES.find(u => u.id === id);

export const barajar = (arr) => {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
const rango = (n) => Array.from({ length: n }, (_, i) => i);

// ── Actividades de cada unidad ──────────────────────────────────────────────
export const TIPOS_ACT = [
  { id: "vocab",     label: "Vocabulary",           emoji: "📚", desc: "Palabras con alternativas: imagen, inglés y español" },
  { id: "escribe",   label: "Write the word",       emoji: "✏️", desc: "Escribe la palabra: con imagen, en español o por dictado" },
  { id: "oraciones", label: "Complete the sentence", emoji: "🧩", desc: "Completa oraciones eligiendo o escribiendo" },
  { id: "construye", label: "Build sentences",      emoji: "🔀", desc: "Ordena las palabras y responde escribiendo" },
  { id: "lectura",   label: "Read and answer",      emoji: "📖", desc: "Lee el texto y responde: alternativas, V/F y escritura" },
  { id: "ensayo",    label: "Unit test",            emoji: "📝", desc: "Preguntas mezcladas de toda la unidad, como en la prueba" },
];
export const actId = (u, tipo) => `ingles4.${u}${tipo}`;
export const ACT_GENERAL = "ingles4.general";
export const ACT_REFUERZO = "ingles4.refuerzo";

// ── Normalización de lo que escribe el alumno ───────────────────────────────
export const norm = (s) => String(s ?? "")
  .toLowerCase()
  .replace(/[’‘`´]/g, "'")
  .replace(/-/g, " ")
  .replace(/[.,!?;:"()]/g, "")
  .replace(/\s+/g, " ")
  .trim();
const sinArticulo = (s) => norm(s).replace(/^(the|a|an) /, "");

// Formas equivalentes de una respuesta corta (isn't / is not, she's / she is…)
function variantes(c) {
  const out = new Set([c]);
  const n = norm(c);
  const m = n.match(/^(is|are|does|do|did|was|were|has|have|should|would|could)n't$/);
  if (m) out.add(`${m[1]} not`);
  if (n === "can't") { out.add("cannot"); out.add("can not"); }
  if (n === "cannot") { out.add("can't"); out.add("can not"); }
  const k = n.match(/^(he|she|it|that|there|what|where|who|here)'s$/); if (k) out.add(`${k[1]} is`);
  const k2 = n.match(/^(i)'m$/); if (k2) out.add("i am");
  const k3 = n.match(/^(we|they|you)'re$/); if (k3) out.add(`${k3[1]} are`);
  return [...out];
}

export const coincide = (resp, aceptadas) => {
  const r = norm(resp), rs = sinArticulo(resp);
  if (!r) return false;
  return aceptadas.some(a => variantes(a).some(v => norm(v) === r || sinArticulo(v) === rs));
};

// ── Construcción de preguntas ───────────────────────────────────────────────
const emojiUnico = (u, v) => v[2] && u.vocab.filter(x => x[3] === v[3] && x[2] === v[2]).length === 1;

function distractoresVocab(u, v, idx, n = 3) {
  const vistos = new Set([norm(v[idx])]);
  const out = [];
  const pool = [...barajar(u.vocab.filter(x => x[3] === v[3] && x[0] !== v[0])), ...barajar(u.vocab.filter(x => x[3] !== v[3]))];
  for (const x of pool) {
    const k = norm(x[idx]);
    if (!vistos.has(k)) { vistos.add(k); out.push(x[idx]); }
    if (out.length === n) break;
  }
  return out;
}

const base = (u, tipo, id) => ({ key: `i4:${u.id}:${tipo}:${id}`, unidad: u.id, color: u.color });

function qVocab(u, v) {
  const dir = emojiUnico(u, v) ? ["en-es", "es-en", "emoji-en"][Math.floor(Math.random() * 3)] : (Math.random() < 0.5 ? "en-es" : "es-en");
  const b = base(u, "v", v[0]);
  const comun = { ...b, tipo: "mc", act: actId(u.id, "vocab"), etiqueta: `${v[0]} = ${v[1]}`, solucion: `${v[0]} = ${v[1]}`, habla: v[0], explicacion: `${v[0]} = ${v[1]}` };
  if (dir === "en-es") return { ...comun, enunciado: v[0], grande: true, consigna: "¿Qué significa en español?", emoji: v[2], opciones: barajar([v[1], ...distractoresVocab(u, v, 1)]), correcta: v[1] };
  if (dir === "es-en") return { ...comun, enunciado: v[1], grande: true, consigna: "¿Cómo se dice en inglés?", emoji: v[2], opciones: barajar([v[0], ...distractoresVocab(u, v, 0)]), correcta: v[0] };
  return { ...comun, emoji: v[2], enunciado: "", consigna: "What is it? ¿Cómo se dice en inglés?", opciones: barajar([v[0], ...distractoresVocab(u, v, 0)]), correcta: v[0] };
}

function qEscribe(u, v) {
  const modos = ["es", "dictado"];
  if (emojiUnico(u, v)) modos.push("imagen", "imagen");
  const modo = modos[Math.floor(Math.random() * modos.length)];
  const b = base(u, "w", v[0]);
  const comun = { ...b, tipo: "escribe", act: actId(u.id, "escribe"), etiqueta: `${v[0]} = ${v[1]}`, solucion: v[0], aceptadas: [v[0]], habla: v[0], explicacion: `${v[0]} = ${v[1]}` };
  if (modo === "imagen") return { ...comun, emoji: v[2], enunciado: "", consigna: "Look and write the word in English. Mira y escribe la palabra en inglés." };
  if (modo === "dictado") return { ...comun, escucha: true, pistaEs: v[1], enunciado: "", consigna: "Listen and write what you hear. Escucha y escribe lo que oyes." };
  return { ...comun, enunciado: v[1], grande: true, consigna: "Escribe esta palabra en inglés" };
}

const rellenar = (t, r) => t.replace("___", r);

function qFrase(u, i, escribir) {
  const f = u.frases[i]; if (!f) return null;
  const [texto, correcta, malas, es] = f;
  const b = base(u, escribir ? "c" : "s", i);
  const llena = rellenar(texto, correcta);
  const comun = { ...b, act: actId(u.id, "oraciones"), etiqueta: llena, solucion: llena, habla: llena, explicacion: es, lineas: [texto], caption: "Complete the sentence" };
  if (escribir) return { ...comun, tipo: "escribe", aceptadas: [correcta], consigna: "Escribe la palabra que falta", enunciado: "", pistaEs: es, correcta };
  return { ...comun, tipo: "mc", consigna: "Completa la oración", opciones: barajar([correcta, ...malas]), correcta };
}

function qOrden(u, i) {
  const o = u.orden[i]; if (!o) return null;
  const [oracion, es] = o;
  const palabras = oracion.split(" ");
  let mezcla = palabras.map((t, k) => ({ id: k, t }));
  if (palabras.length > 1) { for (let n = 0; n < 8 && mezcla.every((p, k) => p.id === k); n++) mezcla = barajar(mezcla); }
  return { ...base(u, "o", i), tipo: "ordena", act: actId(u.id, "construye"), etiqueta: oracion, solucion: oracion, habla: oracion, explicacion: es,
    consigna: "Ordena las palabras para formar la oración", pistaEs: es, palabras: mezcla, aceptadas: [oracion], correcta: oracion };
}

function qResp(u, i) {
  const r = u.resp[i]; if (!r) return null;
  const [ctx, pregunta, aceptadas, es] = r;
  return { ...base(u, "a", i), tipo: "escribe", act: actId(u.id, "construye"), etiqueta: `${pregunta} → ${aceptadas[0]}`, solucion: aceptadas[0], aceptadas, habla: aceptadas[0], explicacion: es,
    texto: ctx || "", enunciado: pregunta, consigna: "Escribe la respuesta", pistaEs: es, grande: false, esPregunta: true, correcta: aceptadas[0] };
}

function qLectura(u, li, qi) {
  const l = u.lecturas[li]; const q = l?.q[qi]; if (!q) return null;
  const b = { ...base(u, "r", `${li}.${qi}`), act: actId(u.id, "lectura"), titulo: l.t, texto: l.x, esLectura: true };
  const [p, a, c] = q;
  if (typeof a === "boolean") return { ...b, tipo: "mc", fijo: true, enunciado: p, consigna: "¿Verdadero o falso?", opciones: ["True", "False"], correcta: a ? "True" : "False",
    etiqueta: `${l.t}: ${p} → ${a ? "True" : "False"}`, solucion: a ? "True" : "False", habla: p, explicacion: a ? "True (verdadero)" : "False (falso)" };
  if (Array.isArray(a)) return { ...b, tipo: "escribe", enunciado: p, consigna: "Escribe la respuesta", aceptadas: a, correcta: a[0], pistaEs: c,
    etiqueta: `${l.t}: ${p} → ${a[0]}`, solucion: a[0], habla: a[0], explicacion: c || a[0] };
  return { ...b, tipo: "mc", enunciado: p, consigna: "Elige la respuesta correcta", opciones: barajar([a, ...c]), correcta: a,
    etiqueta: `${l.t}: ${p} → ${a}`, solucion: a, habla: `${p} ${a}`, explicacion: a };
}

export function construir(key) {
  const p = String(key).split(":");
  if (p[0] !== "i4") return null;
  const u = unidad(p[1]); if (!u) return null;
  const id = p.slice(3).join(":");
  try {
    if (p[2] === "v" || p[2] === "w") { const v = u.vocab.find(x => x[0] === id); return v ? (p[2] === "v" ? qVocab(u, v) : qEscribe(u, v)) : null; }
    if (p[2] === "s") return qFrase(u, parseInt(id, 10), false);
    if (p[2] === "c") return qFrase(u, parseInt(id, 10), true);
    if (p[2] === "o") return qOrden(u, parseInt(id, 10));
    if (p[2] === "a") return qResp(u, parseInt(id, 10));
    if (p[2] === "r") { const [li, qi] = id.split(".").map(n => parseInt(n, 10)); return qLectura(u, li, qi); }
  } catch {}
  return null;
}

export const esClave4 = (item) => typeof item === "string" && item.startsWith("i4:");
export const respuestaCorrecta4 = (key) => construir(key)?.solucion || null;

// ── Conjuntos de claves ─────────────────────────────────────────────────────
export const clavesVocab = (u) => u.vocab.map(v => `i4:${u.id}:v:${v[0]}`);
export const clavesEscribe = (u) => u.vocab.map(v => `i4:${u.id}:w:${v[0]}`);
export const clavesFrases = (u, t) => rango(u.frases.length).map(i => `i4:${u.id}:${t}:${i}`);
export const clavesOrden = (u) => rango(u.orden.length).map(i => `i4:${u.id}:o:${i}`);
export const clavesResp = (u) => rango(u.resp.length).map(i => `i4:${u.id}:a:${i}`);
export const clavesLectura = (u) => u.lecturas.flatMap((l, li) => l.q.map((_, qi) => `i4:${u.id}:r:${li}.${qi}`));
export const todasLasClaves = (u) => [...clavesVocab(u), ...clavesEscribe(u), ...clavesFrases(u, "s"), ...clavesFrases(u, "c"), ...clavesOrden(u), ...clavesResp(u), ...clavesLectura(u)];

const tomar = (claves, n) => barajar(claves).slice(0, n);
const armar = (claves) => claves.map(construir).filter(Boolean);

// Dos lecturas completas (cada texto con sus preguntas juntas)
function lecturas(u) {
  const orden = barajar(rango(u.lecturas.length)).slice(0, 2);
  return orden.flatMap(li => u.lecturas[li].q.map((_, qi) => `i4:${u.id}:r:${li}.${qi}`));
}

export function clavesActividad(u, tipo) {
  if (tipo === "vocab") return tomar(clavesVocab(u), 10);
  if (tipo === "escribe") return tomar(clavesEscribe(u), 10);
  if (tipo === "oraciones") return barajar([...tomar(clavesFrases(u, "s"), 5), ...tomar(clavesFrases(u, "c"), 5)]);
  if (tipo === "construye") return barajar([...tomar(clavesOrden(u), 5), ...tomar(clavesResp(u), 5)]);
  if (tipo === "lectura") return lecturas(u);
  // ensayo de la unidad: 15 preguntas de todos los tipos
  return barajar([...tomar(clavesVocab(u), 3), ...tomar(clavesEscribe(u), 2), ...tomar(clavesFrases(u, "s"), 3), ...tomar(clavesFrases(u, "c"), 2),
    ...tomar(clavesOrden(u), 2), ...tomar(clavesResp(u), 1), ...tomar(clavesLectura(u), 2)]);
}

export function generarActividad(uId, tipo) {
  const u = unidad(uId);
  const qs = armar(clavesActividad(u, tipo));
  return tipo === "ensayo" ? qs.map(q => ({ ...q, act: actId(uId, "ensayo") })) : qs;
}

// Prueba general: preguntas al azar de todas las unidades (3 por unidad + 2 extra = 20)
export function generarGeneral(total = 20) {
  const por = Math.floor(total / UNIDADES.length);
  let claves = UNIDADES.flatMap(u => tomar(todasLasClaves(u), por));
  const resto = total - claves.length;
  if (resto > 0) claves = [...claves, ...tomar(UNIDADES.flatMap(u => todasLasClaves(u)).filter(k => !claves.includes(k)), resto)];
  return armar(barajar(claves)).map(q => ({ ...q, act: ACT_GENERAL }));
}

export const generarDeClaves = (keys, total = 10) => armar(tomar(keys, total));
