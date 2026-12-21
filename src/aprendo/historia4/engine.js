// Historia, Geografía y Ciencias Sociales 4° Básico: generador de preguntas.
// Cada unidad (u1…u4.js) trae listas de contenidos; aquí se convierten en preguntas con esta forma:
//   { key, unidad, act, tipo: "mc" | "vf" | "une" | "orden", etiqueta, solucion, explicacion, emoji, enunciado, consigna,
//     opciones, correcta, pistas, pares, items, esLectura, titulo, texto, color }
// Claves de ítem (historial y "Reforzar mis errores"): h4:<unidad>:<tipo>:<índice>
//   t trivia · v verdad/mito · q ¿quién soy? · u parejas · o ordena · r lectura (<lectura>.<pregunta>)
import u1 from "./u1.js";
import u2 from "./u2.js";
import u3 from "./u3.js";
import u4 from "./u4.js";

export const UNIDADES = [u1, u2, u3, u4];
export const unidad = (id) => UNIDADES.find(u => u.id === id);

export const barajar = (arr) => {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
const tomar = (arr, n) => barajar(arr).slice(0, n);

export const TIPOS_ACT = [
  { id: "trivia",  label: "Trivia del explorador", emoji: "🧠", desc: "Preguntas con alternativas sobre lo que aprendiste" },
  { id: "vf",      label: "¿Verdad o mito?",       emoji: "⚖️", desc: "Decide si cada afirmación es verdadera o falsa" },
  { id: "quien",   label: "¿Quién soy?",           emoji: "🕵️", desc: "Adivina con las pistas: lugares, personajes y conceptos" },
  { id: "une",     label: "Une las parejas",       emoji: "🧩", desc: "Relaciona cada concepto con su pareja" },
  { id: "orden",   label: "Ordena la secuencia",   emoji: "🔢", desc: "Pon los pasos y los hechos en el orden correcto" },
  { id: "lectura", label: "Misión lectura",        emoji: "📖", desc: "Lee un texto corto y responde" },
  { id: "ensayo",  label: "Ensayo de la unidad",   emoji: "🏆", desc: "Un poco de todo, como en la prueba" },
];
export const actId = (uId, tipo) => `historia4.${uId}${tipo}`;
export const ACT_GENERAL = "historia4.general";
export const ACT_REFUERZO = "historia4.refuerzo";

const base = (u, t, id) => ({ key: `h4:${u.id}:${t}:${id}`, unidad: u.id, color: u.color });

const qTrivia = (u, i) => {
  const [p, c, m, dato, emoji] = u.trivia[i];
  return { ...base(u, "t", i), act: actId(u.id, "trivia"), tipo: "mc", emoji, enunciado: p, consigna: "Elige la respuesta correcta", opciones: barajar([c, ...m]), correcta: c, explicacion: dato, etiqueta: p, solucion: c };
};
const qVf = (u, i) => {
  const [a, v, ex] = u.vf[i];
  return { ...base(u, "v", i), act: actId(u.id, "vf"), tipo: "vf", emoji: "⚖️", enunciado: a, consigna: "¿Verdadero o falso?", opciones: ["Verdadero", "Falso"], correcta: v ? "Verdadero" : "Falso", explicacion: ex, etiqueta: `${a} → ${v ? "Verdadero" : "Falso"}`, solucion: v ? "Verdadero" : "Falso" };
};
const qQuien = (u, i) => {
  const [pistas, c, m] = u.quien[i];
  return { ...base(u, "q", i), act: actId(u.id, "quien"), tipo: "mc", quien: true, emoji: "🕵️", pistas, enunciado: "", consigna: "¿Quién o qué soy?", opciones: barajar([c, ...m]), correcta: c, explicacion: "", etiqueta: `${pistas[0]}… → ${c}`, solucion: c };
};
const qUne = (u, i) => {
  const [consigna, pares] = u.une[i];
  return {
    ...base(u, "u", i), act: actId(u.id, "une"), tipo: "une", emoji: "🧩", enunciado: "", consigna,
    pares: pares.map(([a, b], k) => ({ id: k, a, b })), derecha: barajar(pares.map(([, b], k) => ({ id: k, b }))),
    explicacion: "", etiqueta: consigna, solucion: pares.map(([a, b]) => `${a} → ${b}`).join(" · "),
  };
};
const qOrden = (u, i) => {
  const [consigna, items, ex] = u.orden[i];
  let mezcla = items.map((t, k) => ({ id: k, t }));
  for (let n = 0; n < 10 && mezcla.every((p, k) => p.id === k); n++) mezcla = barajar(mezcla);
  return { ...base(u, "o", i), act: actId(u.id, "orden"), tipo: "orden", emoji: "🔢", enunciado: "", consigna, items: mezcla, explicacion: ex, etiqueta: consigna, solucion: items.join(" → ") };
};
const qLectura = (u, li, qi) => {
  const l = u.lecturas[li], q = l.q[qi];
  const comun = { ...base(u, "r", `${li}.${qi}`), act: actId(u.id, "lectura"), emoji: "📖", esLectura: true, titulo: l.t, texto: l.x };
  if (typeof q[1] === "boolean") return { ...comun, tipo: "vf", enunciado: q[0], consigna: "Según el texto, ¿verdadero o falso?", opciones: ["Verdadero", "Falso"], correcta: q[1] ? "Verdadero" : "Falso", explicacion: "", etiqueta: `${l.t}: ${q[0]} → ${q[1] ? "Verdadero" : "Falso"}`, solucion: q[1] ? "Verdadero" : "Falso" };
  return { ...comun, tipo: "mc", enunciado: q[0], consigna: "Según el texto, elige la respuesta correcta", opciones: barajar([q[1], ...q[2]]), correcta: q[1], explicacion: "", etiqueta: `${l.t}: ${q[0]}`, solucion: q[1] };
};

// key → pregunta (o null si ya no existe)
export const construir = (key) => {
  const [, uId, t, id] = String(key).split(":");
  const u = unidad(uId);
  if (!u) return null;
  try {
    if (t === "r") { const [li, qi] = id.split(".").map(Number); return u.lecturas[li]?.q[qi] ? qLectura(u, li, qi) : null; }
    const i = Number(id);
    if (t === "t") return u.trivia[i] ? qTrivia(u, i) : null;
    if (t === "v") return u.vf[i] ? qVf(u, i) : null;
    if (t === "q") return u.quien[i] ? qQuien(u, i) : null;
    if (t === "u") return u.une[i] ? qUne(u, i) : null;
    if (t === "o") return u.orden[i] ? qOrden(u, i) : null;
  } catch { return null; }
  return null;
};
export const esClaveH4 = (k) => typeof k === "string" && k.startsWith("h4:");
export const respuestaCorrectaH4 = (k) => construir(k)?.solucion ?? null;

const idx = (n) => Array.from({ length: n }, (_, i) => i);
const claves = (u, t, n) => idx(n).map(i => `h4:${u.id}:${t}:${i}`);
export const clavesTrivia = (u) => claves(u, "t", u.trivia.length);
export const clavesVf = (u) => claves(u, "v", u.vf.length);
export const clavesQuien = (u) => claves(u, "q", u.quien.length);
export const clavesUne = (u) => claves(u, "u", u.une.length);
export const clavesOrden = (u) => claves(u, "o", u.orden.length);
export const clavesLectura = (u) => u.lecturas.flatMap((l, li) => l.q.map((_, qi) => `h4:${u.id}:r:${li}.${qi}`));
export const todasLasClaves = (u) => [...clavesTrivia(u), ...clavesVf(u), ...clavesQuien(u), ...clavesUne(u), ...clavesOrden(u), ...clavesLectura(u)];

const generarClaves = (ks) => ks.map(construir).filter(Boolean);
const textoLectura = (u, li) => u.lecturas[li].q.map((_, qi) => `h4:${u.id}:r:${li}.${qi}`);

export const generarActividad = (uId, tipo) => {
  const u = unidad(uId);
  if (!u) return [];
  switch (tipo) {
    case "trivia": return generarClaves(tomar(clavesTrivia(u), 10));
    case "vf": return generarClaves(tomar(clavesVf(u), 10));
    case "quien": return generarClaves(tomar(clavesQuien(u), 8));
    case "une": return generarClaves(tomar(clavesUne(u), 5));
    case "orden": return generarClaves(tomar(clavesOrden(u), 5));
    case "lectura": {
      // Dos textos completos (cada pregunta se muestra junto a su texto)
      const lis = tomar(idx(u.lecturas.length), Math.min(2, u.lecturas.length));
      return generarClaves(lis.flatMap(li => textoLectura(u, li)));
    }
    case "ensayo": {
      const li = Math.floor(Math.random() * u.lecturas.length);
      return barajar(generarClaves([
        ...tomar(clavesTrivia(u), 5), ...tomar(clavesVf(u), 3), ...tomar(clavesQuien(u), 2),
        ...tomar(clavesUne(u), 2), ...tomar(clavesOrden(u), 1), ...tomar(textoLectura(u, li), 2),
      ]));
    }
    default: return [];
  }
};

// Prueba general: 5 preguntas por unidad (2 trivia, 1 verdad/mito, 1 quién soy, 1 parejas u ordena)
export const generarGeneral = (total = 20) => {
  const por = Math.max(1, Math.round(total / UNIDADES.length));
  const ks = UNIDADES.flatMap(u => [
    ...tomar(clavesTrivia(u), 2), ...tomar(clavesVf(u), 1), ...tomar(clavesQuien(u), 1),
    ...tomar(Math.random() < 0.5 ? clavesUne(u) : clavesOrden(u), 1),
  ].slice(0, por));
  return barajar(generarClaves(ks)).slice(0, total);
};

export const generarDeClaves = (ks, total = 10) => generarClaves(tomar(ks, total));
