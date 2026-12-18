// Prueba general de Inglés 3° Básico: mezcla preguntas de la Unit 4 (Wild Animals) y la Unit 5 (Transport).
// Las claves de ítem son las mismas de cada unidad ("v:", "o:", "t:", "s:", "r:", "f:"), así el historial y "Reforzar mis errores" siguen funcionando.
import { VOCAB } from "./unit4Data.js";
import { FRASES, INICIO } from "./unit4Oraciones.js";
import { crearEnsayo, barajar } from "./unit5Data.js";

export const ACT_GENERAL3 = "ingles.general";

const buscar = (en) => VOCAB.find(v => v.en === en) || { en, es: "", emoji: "" };

const preguntaVocab4 = (v) => {
  const enEs = Math.random() < 0.5;
  const campo = enEs ? "es" : "en";
  const vistos = new Set([v[campo].toLowerCase()]);
  const malas = [];
  barajar(VOCAB.filter(x => x.cat === v.cat && x.en !== v.en)).forEach(x => {
    const k = x[campo].toLowerCase();
    if (!vistos.has(k) && malas.length < 3) { vistos.add(k); malas.push(x[campo]); }
  });
  return {
    key: "v:" + v.en, act: ACT_GENERAL3, tipo: "vocab", emoji: v.emoji || "", caption: "",
    lineas: [enEs ? v.en : v.es], grande: true, habla: v.en, hablaAlElegir: false,
    consigna: enEs ? "¿Qué significa en español?" : "¿Cómo se dice en inglés?",
    opciones: barajar([v[campo], ...malas]), correcta: v[campo], etiqueta: `${v.en} = ${v.es}`, explicacion: `${v.en} = ${v.es}`,
  };
};

const preguntaFrase4 = ([animal, tipo, correcta, malas]) => {
  const a = buscar(animal), c = buscar(correcta);
  return {
    key: `o:${animal}|${tipo}|${correcta}`, act: ACT_GENERAL3, tipo: "frase",
    emoji: a.emoji || "", caption: a.en, lineas: [`${INICIO[tipo]} ___`], habla: `${INICIO[tipo]} ${correcta}`, hablaAlElegir: true,
    consigna: "Completa la oración", opciones: barajar([correcta, ...malas]), correcta,
    etiqueta: `${animal}: ${INICIO[tipo]} ${correcta}.`, explicacion: c.es ? `${correcta} = ${c.es}` : "",
  };
};

export const generarGeneral3 = () => barajar([
  ...barajar(VOCAB).slice(0, 5).map(preguntaVocab4),
  ...barajar(FRASES).slice(0, 5).map(preguntaFrase4),
  ...barajar(crearEnsayo()).slice(0, 10),
]).map(q => ({ ...q, act: ACT_GENERAL3 }));
