import { PREGUNTAS as PREG_EFRAIN } from "./lenguaje/efrainData.js";
import { VOCAB } from "./ingles/unit4Data.js";
import { INICIO } from "./ingles/unit4Oraciones.js";
import { respuestaCorrecta5 } from "./ingles/unit5Data.js";
import { respuestaCorrecta4, UNIDADES as UNID4, TIPOS_ACT as TIPOS4, actId as actId4 } from "./ingles4/engine.js";
import { respuestaCorrectaH4, UNIDADES as UNIDH4, TIPOS_ACT as TIPOSH4, actId as actIdH4 } from "./historia4/engine.js";
import { construir as construirDivision } from "./mate/divisionData.js";
import { construir as construirEcuaciones } from "./mate/ecuacionesData.js";
import { construir as construirPlantas } from "./ciencias/plantasData.js";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase.js";
import { usePermisos } from "./permisos.js";
import { cargarRespuestas, analizarItems } from "./registro.js";

// Respuesta correcta de un ítem registrado, según su clave (para repasar en voz alta con los alumnos)
const respuestaCorrecta = (item) => {
  if (item.startsWith("l:efrain:")) return PREG_EFRAIN.find(p => p.key === item)?.correcta || null;
  if (item.startsWith("v:")) { const v = VOCAB.find(x => x.en === item.slice(2)); return v ? `${v.en} = ${v.es}` : null; }
  if (item.startsWith("o:")) { const [animal, tipo, resp] = item.slice(2).split("|"); return INICIO[tipo] ? `${animal}: ${INICIO[tipo]} ${resp}.` : null; }
  if (item.startsWith("t:") || item.startsWith("s:") || item.startsWith("r:") || item.startsWith("f:")) return respuestaCorrecta5(item);
  if (item.startsWith("d:")) return construirDivision(item)?.solucion || null;
  if (item.startsWith("e:") || item.startsWith("p:")) return construirEcuaciones(item)?.solucion || null;
  if (item.startsWith("c:")) return construirPlantas(item)?.solucion || null;
  if (item.startsWith("m:")) { const p = item.split(":"); return p[2] || null; }
  if (item.startsWith("i4:")) return respuestaCorrecta4(item);
  if (item.startsWith("h4:")) return respuestaCorrectaH4(item);
  return null;
};


const verde = "#22c55e", rojo = "#ef4444", azul = "#3b82f6", amarillo = "#f59e0b";
const card = "#1e293b", border = "#334155", muted = "#94a3b8";

const ACTIVIDADES = [
  { id: "todas", label: "Todas las actividades" },
  { id: "ingles.unit5", label: "Inglés · Unit 5: Vocabulario" },
  { id: "ingles.unit5fotos", label: "Inglés · Unit 5: Mira y responde" },
  { id: "ingles.unit5oraciones", label: "Inglés · Unit 5: Complete the sentence" },
  { id: "ingles.unit5lectura", label: "Inglés · Unit 5: Read and answer" },
  { id: "ingles.unit5ensayo", label: "Inglés · Unit 5: Ensayo de la prueba" },
  { id: "ingles.unit4", label: "Inglés · Unit 4: Vocabulario" },
  { id: "ingles.unit4oraciones", label: "Inglés · Unit 4: Complete the sentence" },
  { id: "ingles.general", label: "Inglés · Prueba general (Unit 4 + Unit 5)" },
  ...UNID4.flatMap(u => TIPOS4.map(t => ({ id: actId4(u.id, t.id), label: `Inglés 4° · Unit ${u.n}: ${t.label}` }))),
  { id: "ingles4.general", label: "Inglés 4° · Prueba general" },
  ...UNIDH4.flatMap(u => TIPOSH4.map(t => ({ id: actIdH4(u.id, t.id), label: `Historia 4° · Unidad ${u.n}: ${t.label}` }))),
  { id: "historia4.general", label: "Historia 4° · Prueba general" },
  { id: "mate.general", label: "Matemáticas · Prueba general" },
  { id: "lenguaje.efrain", label: "Lenguaje · Efraín en La Vega" },
  { id: "matematicas.cuadricula", label: "Hab. Matemáticas · Encuentra la casilla" },
  { id: "matematicas.localizar", label: "Hab. Matemáticas · Localiza los objetos" },
  { id: "matematicas.mapa", label: "Hab. Matemáticas · Mapa del Reino" },
  { id: "mate.eq_incognita", label: "Matemáticas · Ecuaciones: Encuentra la incógnita" },
  { id: "mate.eq_balanza", label: "Matemáticas · Ecuaciones: La balanza" },
  { id: "mate.eq_comprobar", label: "Matemáticas · Ecuaciones: Operación inversa y comprobación" },
  { id: "mate.eq_figuras", label: "Matemáticas · Ecuaciones: Figuras con valores" },
  { id: "mate.eq_problemas", label: "Matemáticas · Ecuaciones: Problemas ¿qué número es?" },
  { id: "mate.eq_plantea", label: "Matemáticas · Ecuaciones: Plantea la ecuación" },
  { id: "mate.pa_secuencia", label: "Matemáticas · Patrones: Completa la secuencia" },
  { id: "mate.pa_regla", label: "Matemáticas · Patrones: ¿Cuál es la regla?" },
  { id: "mate.pa_figuras", label: "Matemáticas · Patrones: Figuras y colores" },
  { id: "mate.ep_ensayo", label: "Matemáticas · Ecuaciones y Patrones: Ensayo de la prueba" },
  { id: "mate.resta", label: "Matemáticas · Divisiones: Resta repetida" },
  { id: "mate.reparto", label: "Matemáticas · Divisiones: Repartir en partes iguales" },
  { id: "mate.tablas", label: "Matemáticas · Divisiones: Tablas y divisiones" },
  { id: "mate.familias", label: "Matemáticas · Divisiones: Multiplicar y dividir" },
  { id: "mate.problemas", label: "Matemáticas · Divisiones: Problemas" },
  { id: "ciencias.partes", label: "Ciencias · Plantas: Partes de la planta" },
  { id: "ciencias.funciones", label: "Ciencias · Plantas: ¿Qué función cumple cada parte?" },
  { id: "ciencias.necesidades", label: "Ciencias · Plantas: Lo que necesitan" },
  { id: "ciencias.fotosintesis", label: "Ciencias · Plantas: Fotosíntesis" },
  { id: "ciencias.orden", label: "Ciencias · Plantas: Ordena la fotosíntesis" },
  { id: "ciencias.flor", label: "Ciencias · Plantas: La flor y sus partes" },
  { id: "ciencias.polinizacion", label: "Ciencias · Plantas: Polinización" },
  { id: "ciencias.ordenpolin", label: "Ciencias · Plantas: Ordena la polinización" },
  { id: "ciencias.dispersion", label: "Ciencias · Plantas: Dispersión de las semillas" },
  { id: "ciencias.germinacion", label: "Ciencias · Plantas: Germinación" },
  { id: "ciencias.ciclo", label: "Ciencias · Plantas: Ciclo de vida" },
  { id: "ciencias.ordenciclo", label: "Ciencias · Plantas: Ordena el ciclo de vida" },
  { id: "ciencias.ordenviaje", label: "Ciencias · Plantas: De la flor a una planta nueva" },
  { id: "ciencias.tipos", label: "Ciencias · Plantas: Tipos de plantas" },
  { id: "ciencias.usos", label: "Ciencias · Plantas: Usos de las plantas" },
  { id: "ciencias.nativas", label: "Ciencias · Plantas: Plantas nativas de Chile" },
  { id: "ciencias.ensayo", label: "Ciencias · Plantas: Ensayo de la prueba" },
];

const ASIGNATURAS = [
  { id: "total", label: "Total" },
  { id: "ingles", label: "Inglés" },
  { id: "ingles4", label: "Inglés 4°" },
  { id: "historia4", label: "Historia 4°" },
  { id: "lenguaje", label: "Lenguaje" },
  { id: "mate", label: "Matemáticas" },
  { id: "matematicas", label: "Hab. Matemáticas" },
  { id: "ciencias", label: "Ciencias" },
];
const dia = (f) => { try { return new Date(f).toLocaleDateString("sv-SE"); } catch { return ""; } };
const fechaCorta = (f) => { try { return new Date(f).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" }); } catch { return ""; } };

const TABS = [
  { id: "resumen", emoji: "📌", label: "Resumen" },
  { id: "detalle", emoji: "🧾", label: "Detalle" },
  { id: "aciertos", emoji: "🎯", label: "Aciertos" },
  { id: "evolucion", emoji: "📈", label: "Evolución" },
  { id: "actividad", emoji: "📅", label: "Actividad" },
  { id: "errores", emoji: "❗", label: "Errores" },
  { id: "ranking", emoji: "🏆", label: "Ranking" },
];
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const colorAcierto = (p) => (p >= 80 ? verde : p >= 50 ? amarillo : rojo);

const Tile = ({ valor, label, color = "white" }) => (
  <div style={{ flex: "1 1 120px", background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "14px 16px", textAlign: "center" }}>
    <div style={{ color, fontSize: 28, fontWeight: 900 }}>{valor}</div>
    <div style={{ color: muted, fontSize: 12 }}>{label}</div>
  </div>
);

const Titulo = ({ children }) => (
  <div style={{ color: "#475569", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, margin: "22px 0 8px" }}>{children}</div>
);

const selectStyle = { background: "#0f172a", color: "white", border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, maxWidth: "100%" };


// ── Control de actividad ─────────────────────────────────────────────────────
// Una "sesión" = bloque de respuestas seguidas en una misma actividad; se corta tras 30 min sin responder.
const GAP_SESION = 30 * 60 * 1000;
const SEM_VENT = 12;   // semanas máximas para los promedios semanales
const fmt1 = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");
const NOMBRE_ASIG = { ingles: "Inglés", ingles4: "Inglés 4°", historia4: "Historia 4°", lenguaje: "Lenguaje", mate: "Matemáticas", matematicas: "Hab. Matemáticas", ciencias: "Ciencias Naturales" };
const ASIGS = ["ingles", "ingles4", "historia4", "lenguaje", "mate", "matematicas", "ciencias"];
// Tiempo estimado: suma de los intervalos entre respuestas seguidas (máx. 2 min por pregunta) + 15 s por sesión
const MS_INI = 15 * 1000, MS_MAX = 2 * 60 * 1000;
// Alerta de baja sostenida: las últimas N sesiones (con al menos MIN_RESP respuestas) de una asignatura bajo el umbral
const ALERTA_N = 3, ALERTA_MIN_RESP = 3, ALERTA_UMBRAL = 50;
const fmtMin = (ms) => { const m = Math.round(ms / 60000); if (m < 1) return ms > 0 ? "<1 min" : "0 min"; if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${r} min` : `${h} h`; };
const lunesDe = (iso) => { const d = new Date(iso); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const keyDia = (d) => d.toLocaleDateString("sv-SE");
const DIAS_SEM = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const asigDe = (actividad) => (actividad || "").split(".")[0];
const fechaHora = (f) => { try { return new Date(f).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }); } catch { return ""; } };
const fechaDia = (iso) => { try { return new Date(iso + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "2-digit" }); } catch { return iso; } };

// rs: respuestas de UNA persona (cualquier orden). Devuelve datos por actividad y por asignatura.
function resumenPersona(rs) {
  const act = {}, asig = {};
  ASIGS.forEach(a => { asig[a] = { ses: 0, resp: 0, ok: 0, ms: 0, ultima: null, dias: {}, sem: [0,0,0,0,0,0,0], vResp: 0, vDias: new Set() }; });
  const orden = [...rs].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en));
  // Promedio semanal: semanas (lunes a domingo) desde su primera práctica, máx. las últimas SEM_VENT, contando las semanas sin práctica
  const SEM = 7 * 24 * 3600 * 1000;
  const lunesAhora = lunesDe(new Date().toISOString()).getTime();
  let ini = 0, nSem = 0;
  if (orden.length) { ini = Math.max(lunesDe(orden[0].creado_en).getTime(), lunesAhora - (SEM_VENT - 1) * SEM); nSem = Math.round((lunesAhora - ini) / SEM) + 1; }
  const vent = { resp: 0, dias: new Set() };
  const semanas8 = Array.from({ length: 8 }, (_, i) => ({ ini: new Date(lunesAhora - (7 - i) * SEM), resp: 0 }));
  const prev = {}, cur = {}, sesiones = [];
  orden.forEach(r => {
    const a = (act[r.actividad] = act[r.actividad] || { ses: 0, resp: 0, ok: 0, ms: 0, ultima: null });
    const t = new Date(r.creado_en).getTime();
    let inc;
    if (prev[r.actividad] === undefined || t - prev[r.actividad] > GAP_SESION) {
      a.ses++; inc = MS_INI;
      cur[r.actividad] = { asig: asigDe(r.actividad), act: r.actividad, inicio: r.creado_en, resp: 0, ok: 0 };
      sesiones.push(cur[r.actividad]);
    } else inc = Math.min(t - prev[r.actividad], MS_MAX);
    prev[r.actividad] = t;
    cur[r.actividad].resp++; if (r.correcta) cur[r.actividad].ok++;
    a.ms += inc;
    a.resp++; if (r.correcta) a.ok++; a.ultima = r.creado_en;
    const g = asig[asigDe(r.actividad)];
    if (g) {
      g.ms += inc;
      g.resp++; if (r.correcta) g.ok++; g.ultima = r.creado_en;
      const d = dia(r.creado_en); g.dias[d] = (g.dias[d] || 0) + 1;
      g.sem[new Date(r.creado_en).getDay()]++;
      if (t >= ini) { g.vResp++; g.vDias.add(d); }
    }
    if (t >= ini) { vent.resp++; vent.dias.add(dia(r.creado_en)); }
    const wi = t >= lunesAhora ? 7 : 7 - Math.ceil((lunesAhora - t) / SEM);
    if (wi >= 0 && wi < 8) semanas8[wi].resp++;
  });
  Object.keys(act).forEach(k => { const g = asig[asigDe(k)]; if (g) g.ses += act[k].ses; });
  const dias = new Set(rs.map(r => dia(r.creado_en)));
  ASIGS.forEach(a => { const g = asig[a]; g.promResp = nSem ? g.vResp / nSem : 0; g.promDias = nSem ? g.vDias.size / nSem : 0; });
  return { nSem, promResp: nSem ? vent.resp / nSem : 0, promDias: nSem ? vent.dias.size / nSem : 0, semanas8, act, asig, sesiones, ms: Object.values(act).reduce((n, x) => n + x.ms, 0), ok: rs.filter(r => r.correcta).length, nDias: dias.size, ses: Object.values(act).reduce((n, x) => n + x.ses, 0), ultima: orden.length ? orden[orden.length - 1].creado_en : null, total: rs.length };
}

export default function Reporte({ onVolver }) {
  const { alumnos } = usePermisos();
  const [rows, setRows] = useState(null);
  const [accesos, setAccesos] = useState([]);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("resumen");
  const [evoAsig, setEvoAsig] = useState("total");
  const [act, setAct] = useState("todas");
  const [quien, setQuien] = useState("todos");
  const [incluirAdmins, setIncluirAdmins] = useState(false);
  const [incluirExternos, setIncluirExternos] = useState(true);   // alumnos de otros cursos / hermanos
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [r, a] = await Promise.all([cargarRespuestas(), supabase.from("accesos").select("*")]);
        setRows(r); setAccesos(a.data || []);
      } catch (e) { setError(e?.message || "No se pudo cargar el reporte"); }
    })();
  }, []);

  const info = useMemo(() => {
    const m = {};
    accesos.forEach(a => {
      const al = (alumnos || []).find(x => x.id === a.alum_id);
      const ext = !!al?.externo || (!al && !!a.alumno_externo);
      const norm = t => String(t || "").trim().toLowerCase().replace(/\s+/g, " ");
      m[a.email] = { clave: a.alum_id && al ? "al:" + a.alum_id : a.alumno_externo ? "ex:" + norm(a.alumno_externo) : a.email, externo: ext, nombre: al ? `${al.nombres || ""} ${al.apellidos || ""}`.trim() + (al.externo ? ` (${al.cursoExterno || "otro curso"})` : "") : (a.alumno_externo || a.nombre || a.email), rol: a.rol, estado: a.estado, esPrueba: a.rol === "admin" || (a.rol === "directivo" && !a.alum_id && !a.alumno_externo) };
    });
    return m;
  }, [accesos, alumnos]);
  // Persona = alumno (varios accesos de apoderados del mismo alumno cuentan como una sola persona) o el propio acceso
  const ck = (email) => info[email]?.clave || email;
  const personas = useMemo(() => {
    const m = {};
    Object.entries(info).forEach(([email, i]) => {
      const x = m[i.clave];
      if (!x) m[i.clave] = { nombre: i.nombre, externo: i.externo, esPrueba: i.esPrueba, estado: i.estado, rol: i.rol };
      else { x.esPrueba = x.esPrueba && i.esPrueba; if (i.estado === "aprobado") x.estado = "aprobado"; }
    });
    return m;
  }, [info]);
  const nombre = (k) => personas[k]?.nombre || info[k]?.nombre || k;
  const vis = (email) => (incluirAdmins || !info[email]?.esPrueba) && (incluirExternos || !info[email]?.externo);

  const base = useMemo(
    () => (rows || []).filter(r => vis(r.email) && (act === "todas" || r.actividad === act)),
    [rows, info, incluirAdmins, incluirExternos, act]
  );
  const sel = useMemo(() => (quien === "todos" ? base : base.filter(r => ck(r.email) === quien)), [base, quien]);

  const items = useMemo(() => Object.values(analizarItems(sel)).filter(x => x.errores > 0)
    .sort((a, b) => b.errores - a.errores || pct(b.errores, b.intentos) - pct(a.errores, a.intentos)), [sel]);

  const alumnosTabla = useMemo(() => {
    const por = {};
    base.forEach(r => { (por[ck(r.email)] = por[ck(r.email)] || []).push(r); });
    return Object.entries(por).map(([email, rs]) => {
      const ok = rs.filter(r => r.correcta).length;
      const pend = Object.values(analizarItems(rs)).filter(x => x.pendiente).length;
      return { email, nombre: nombre(email), total: rs.length, ok, p: pct(ok, rs.length), pend };
    }).sort((a, b) => a.p - b.p);
  }, [base, info, personas]);



  // Control de actividad por persona (sin el filtro de actividad). Incluye a quienes tienen acceso y aún no registran nada.
  const [ordenCtl, setOrdenCtl] = useState("ultima");
  const control = useMemo(() => {
    const por = {};
    (rows || []).filter(r => vis(r.email)).forEach(r => { (por[ck(r.email)] = por[ck(r.email)] || []).push(r); });
    Object.entries(personas).forEach(([k, i]) => {
      if (i.estado === "aprobado" && !i.esPrueba && i.rol !== "admin" && (incluirExternos || !i.externo) && !por[k]) por[k] = [];
    });
    const lista = Object.entries(por).map(([email, rs]) => ({ email, nombre: nombre(email), ...resumenPersona(rs) }));
    const f = {
      ultima: (a, b) => (b.ultima ? new Date(b.ultima).getTime() : -1) - (a.ultima ? new Date(a.ultima).getTime() : -1),
      sesiones: (a, b) => b.ses - a.ses || b.nDias - a.nDias,
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
      sinActividad: (a, b) => (a.ses - b.ses) || a.nombre.localeCompare(b.nombre, "es"),
    }[ordenCtl];
    return lista.sort(f);
  }, [rows, info, personas, incluirAdmins, incluirExternos, ordenCtl]);
  // Tasa de aciertos del curso por asignatura (suma de todas las respuestas de los alumnos listados)
  const tasaCurso = useMemo(() => {
    const t = { total: { resp: 0, ok: 0 } };
    ASIGS.forEach(a => { t[a] = { resp: 0, ok: 0 }; });
    control.forEach(x => {
      t.total.resp += x.total; t.total.ok += x.ok;
      ASIGS.forEach(a => { t[a].resp += x.asig[a].resp; t[a].ok += x.asig[a].ok; });
    });
    return t;
  }, [control]);
  // Resumen: quiénes practicaron en los últimos 7 días y quiénes no
  const resumen = useMemo(() => {
    const ahora = Date.now(), SEMANA = 7 * 24 * 3600 * 1000;
    const activos7 = control.filter(x => x.ultima && ahora - new Date(x.ultima).getTime() <= SEMANA);
    const conRegistro = control.filter(x => x.total > 0);
    const inactivos = control.filter(x => !x.ultima || ahora - new Date(x.ultima).getTime() > SEMANA)
      .sort((a, b) => (a.ultima ? new Date(a.ultima).getTime() : 0) - (b.ultima ? new Date(b.ultima).getTime() : 0));
    const apoyo = conRegistro.filter(x => x.total >= 5).slice().sort((a, b) => pct(a.ok, a.total) - pct(b.ok, b.total)).slice(0, 5);
    const prom = (k) => (conRegistro.length ? conRegistro.reduce((n, x) => n + x[k], 0) / conRegistro.length : 0);
    return { activos7, conRegistro, inactivos, apoyo, promResp: prom("promResp"), promDias: prom("promDias") };
  }, [control]);
  // Ranking de rendimiento: mejores aciertos (o más respuestas / más constantes) en un período y asignatura
  const [destPer, setDestPer] = useState("todo");     // "7" | "30" | "todo"
  const [destCrit, setDestCrit] = useState("aciertos"); // aciertos | resp | dias
  const [destAsig, setDestAsig] = useState("total");
  const [histTodas, setHistTodas] = useState({});   // asignatura → ver todas las sesiones en la ficha
  const DEST_MIN = 10;   // respuestas mínimas para entrar al ranking de aciertos
  const destacados = useMemo(() => {
    const desde = destPer === "todo" ? 0 : Date.now() - Number(destPer) * 24 * 3600 * 1000;
    const por = {};
    (rows || []).filter(r => vis(r.email) && new Date(r.creado_en).getTime() >= desde).forEach(r => {
      const x = (por[ck(r.email)] = por[ck(r.email)] || { email: ck(r.email), resp: 0, ok: 0, dias: new Set(), ultima: r.creado_en, asig: {} });
      const a = asigDe(r.actividad);
      const g = (x.asig[a] = x.asig[a] || { resp: 0, ok: 0 });
      g.resp++; if (r.correcta) g.ok++;
      if (destAsig !== "total" && a !== destAsig) return;
      x.resp++; if (r.correcta) x.ok++;
      x.dias.add(dia(r.creado_en));
      if (r.creado_en > x.ultima) x.ultima = r.creado_en;
    });
    const lista = Object.values(por).filter(x => x.resp > 0).map(x => ({ ...x, nombre: nombre(x.email), nDias: x.dias.size, p: pct(x.ok, x.resp) }));
    const orden = {
      resp: (a, b) => b.resp - a.resp || b.nDias - a.nDias,
      dias: (a, b) => b.nDias - a.nDias || b.resp - a.resp,
      aciertos: (a, b) => b.p - a.p || b.resp - a.resp || b.nDias - a.nDias,
    }[destCrit];
    const clasif = destCrit === "aciertos" ? lista.filter(x => x.resp >= DEST_MIN) : lista;
    const todos = clasif.slice().sort(orden);
    const bajoMin = destCrit === "aciertos" ? lista.filter(x => x.resp < DEST_MIN).sort((a, b) => b.p - a.p || b.resp - a.resp) : [];
    const maxResp = Math.max(1, ...lista.map(x => x.resp));
    return { todos, top: todos.slice(0, 5), bajoMin, n: lista.length, maxResp, resp: lista.reduce((n, x) => n + x.resp, 0) };
  }, [rows, info, personas, incluirAdmins, incluirExternos, destPer, destCrit, destAsig]);

  const chipDest = (activo, color, onClick, label) => (
    <button key={label} onClick={onClick} style={{ background: activo ? color : "#0f172a", color: "white", border: `1px solid ${activo ? color : border}`, borderRadius: 20, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{label}</button>
  );
  const filtrosDest = (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        {[["aciertos", "Mejores aciertos"], ["resp", "Más respuestas"], ["dias", "Más constantes"]].map(([k, l]) => chipDest(destCrit === k, verde, () => setDestCrit(k), l))}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        {[["7", "Últimos 7 días"], ["30", "Últimos 30 días"], ["todo", "Todo el tiempo"]].map(([k, l]) => chipDest(destPer === k, azul, () => setDestPer(k), l))}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {ASIGNATURAS.map(a => chipDest(destAsig === a.id, "#8b5cf6", () => setDestAsig(a.id), a.id === "total" ? "Todas" : a.label))}
      </div>
    </>
  );
  const filaDest = (x, i) => (
    <button key={x.email} onClick={() => { setQuien(x.email); setTab("detalle"); }}
      style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: "pointer" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: "white", fontSize: 14 }}>
        <span style={{ width: 28, textAlign: "center", fontWeight: 800, color: i < 3 ? amarillo : muted }}>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</span>
        <span style={{ fontWeight: 600, flex: 1, minWidth: 0 }}>{x.nombre}</span>
        <span style={{ fontWeight: 800, whiteSpace: "nowrap", color: destCrit === "dias" ? verde : destCrit === "resp" ? azul : colorAcierto(x.p) }}>
          {destCrit === "dias" ? `${x.nDias} ${x.nDias === 1 ? "día" : "días"}` : destCrit === "resp" ? `${x.resp} resp.` : `${x.p}%`}
        </span>
      </div>
      <div style={{ height: 5, background: "#0f172a", borderRadius: 3, margin: "6px 0 3px 38px" }}>
        <div style={{ width: `${destCrit === "dias" ? pct(x.nDias, destacados.todos[0]?.nDias || 1) : destCrit === "resp" ? pct(x.resp, destacados.maxResp) : x.p}%`, height: "100%", background: destCrit === "dias" ? verde : destCrit === "resp" ? azul : colorAcierto(x.p), borderRadius: 3 }} />
      </div>
      <div style={{ color: muted, fontSize: 11, marginLeft: 38 }}>
        {destCrit !== "aciertos" ? `${x.p}% de aciertos · ` : ""}{x.ok}/{x.resp} resp. · {x.nDias} {x.nDias === 1 ? "día" : "días"} con actividad · última {fechaCorta(x.ultima)}
        {destAsig === "total" && ASIGS.filter(a => x.asig[a]?.resp > 0).length > 1 && (
          <div style={{ marginTop: 2 }}>{ASIGS.filter(a => x.asig[a]?.resp > 0).map((a, j) => <span key={a}>{j > 0 ? " · " : ""}{NOMBRE_ASIG[a].replace(" Naturales", "")} <b style={{ color: colorAcierto(pct(x.asig[a].ok, x.asig[a].resp)) }}>{pct(x.asig[a].ok, x.asig[a].resp)}%</b></span>)}</div>
        )}
      </div>
    </button>
  );
  // Ficha de detalle: un alumno (o todo el curso) por asignatura
  const ficha = useMemo(() => {
    const sel = control.filter(x => (quien === "todos" ? x.total > 0 : x.email === quien));
    if (!sel.length || !sel.some(x => x.total > 0)) return null;
    const rsAll = (rows || []).filter(r => vis(r.email) && (quien === "todos" || ck(r.email) === quien));
    const media = (arr) => (arr.length ? arr.reduce((n, v) => n + v, 0) / arr.length : 0);
    const asig = ASIGS.map(a => {
      const gs = sel.map(x => x.asig[a]).filter(g => g.resp > 0);
      const resp = gs.reduce((n, g) => n + g.resp, 0), ok = gs.reduce((n, g) => n + g.ok, 0);
      const its = Object.values(analizarItems(rsAll.filter(r => asigDe(r.actividad) === a)));
      const errores = its.filter(x => x.errores > 0).sort((p, q) => q.errores - p.errores || pct(q.errores, q.intentos) - pct(p.errores, p.intentos)).slice(0, 3);
      const acts = ACTIVIDADES.filter(ac => ac.id !== "todas" && asigDe(ac.id) === a).map(ac => {
        const t = { id: ac.id, label: ac.label, resp: 0, ok: 0 };
        sel.forEach(x => { const d = x.act[ac.id]; if (d) { t.resp += d.resp; t.ok += d.ok; } });
        return t;
      }).filter(t => t.resp >= 3).sort((p, q) => pct(q.ok, q.resp) - pct(p.ok, p.resp));
      return {
        a, resp, ok, p: pct(ok, resp), n: gs.length,
        ses: gs.reduce((n, g) => n + g.ses, 0), ms: gs.reduce((n, g) => n + g.ms, 0),
        ultima: gs.reduce((m, g) => (!m || g.ultima > m ? g.ultima : m), null),
        promResp: media(gs.map(g => g.promResp)), promDias: media(gs.map(g => g.promDias)),
        dominados: its.filter(x => x.dominado).length, pendientes: its.filter(x => x.pendiente).length,
        errores, mejor: acts.length > 1 ? acts[0] : null, peor: acts.length > 1 ? acts[acts.length - 1] : null,
        sesiones: quien === "todos" ? [] : (sel[0].sesiones || []).filter(z => z.asig === a).slice().sort((p, q) => new Date(q.inicio) - new Date(p.inicio)),
      };
    });
    const conAct = sel.filter(x => x.total > 0);
    const semanas = Array.from({ length: 8 }, (_, i) => ({ ini: sel[0].semanas8[i].ini, resp: sel.reduce((n, x) => n + x.semanas8[i].resp, 0) }));
    const resp = conAct.reduce((n, x) => n + x.total, 0), ok = conAct.reduce((n, x) => n + x.ok, 0);
    return {
      curso: quien === "todos", nombre: quien === "todos" ? "Todo el curso" : sel[0].nombre, n: conAct.length,
      resp, ok, ms: conAct.reduce((n, x) => n + x.ms, 0), ses: conAct.reduce((n, x) => n + x.ses, 0),
      nDias: quien === "todos" ? null : sel[0].nDias, ultima: conAct.reduce((m, x) => (!m || x.ultima > m ? x.ultima : m), null),
      promResp: media(conAct.map(x => x.promResp)), promDias: media(conAct.map(x => x.promDias)), nSem: quien === "todos" ? null : sel[0].nSem,
      semanas, asig,
    };
  }, [control, rows, quien, info, personas, incluirAdmins, incluirExternos]);

  // Alertas de baja sostenida: últimas N sesiones de una asignatura, todas bajo el umbral
  const alertas = useMemo(() => {
    const out = [];
    control.forEach(x => ASIGS.forEach(a => {
      const ses = (x.sesiones || []).filter(z => z.asig === a && z.resp >= ALERTA_MIN_RESP).sort((m, n) => new Date(m.inicio) - new Date(n.inicio));
      if (ses.length < ALERTA_N) return;
      const ult = ses.slice(-ALERTA_N).map(z => pct(z.ok, z.resp));
      if (ult.every(p => p < ALERTA_UMBRAL)) out.push({ email: x.email, nombre: x.nombre, asig: a, ult, desde: ses[ses.length - ALERTA_N].inicio });
    }));
    return out.sort((m, n) => (m.ult.reduce((u, v) => u + v, 0) / ALERTA_N) - (n.ult.reduce((u, v) => u + v, 0) / ALERTA_N));
  }, [control]);

  // Evolución semanal de la tasa de aciertos (curso o alumno; total o una asignatura). Últimas 12 semanas.
  const evo = useMemo(() => {
    const rs = (rows || []).filter(r => vis(r.email)
      && (quien === "todos" || ck(r.email) === quien) && (evoAsig === "total" || asigDe(r.actividad) === evoAsig));
    if (!rs.length) return { semanas: [], total: 0, ok: 0 };
    const por = {};
    rs.forEach(r => { const k = keyDia(lunesDe(r.creado_en)); const x = (por[k] = por[k] || { resp: 0, ok: 0 }); x.resp++; if (r.correcta) x.ok++; });
    const ini = lunesDe(rs.reduce((m, r) => (r.creado_en < m ? r.creado_en : m), rs[0].creado_en));
    const fin = lunesDe(new Date().toISOString());
    const semanas = [];
    for (let d = new Date(ini); d <= fin; d.setDate(d.getDate() + 7)) {
      const k = keyDia(d), x = por[k];
      semanas.push({ k, fecha: new Date(d), resp: x ? x.resp : 0, ok: x ? x.ok : 0, p: x ? pct(x.ok, x.resp) : null });
    }
    return { semanas: semanas.slice(-12), total: rs.length, ok: rs.filter(r => r.correcta).length };
  }, [rows, info, incluirAdmins, incluirExternos, quien, evoAsig]);
  const [ordAc, setOrdAc] = useState("desc");   // desc = mayor a menor tasa total
  const [celda, setCelda] = useState(null);       // { quien: email | "curso", asig: "total" | asignatura }
  const tablaAciertos = useMemo(() => control.filter(x => x.total > 0).slice().sort((a, b) =>
    (ordAc === "desc" ? -1 : 1) * (pct(a.ok, a.total) - pct(b.ok, b.total)) || b.total - a.total || a.nombre.localeCompare(b.nombre, "es")), [control, ordAc]);
  // Aciertos por actividad para la celda elegida (alumno o curso, de una asignatura o del total)
  const detalleCelda = useMemo(() => {
    if (!celda) return null;
    const fuente = celda.quien === "curso" ? control : control.filter(x => x.email === celda.quien);
    if (!fuente.length) return null;
    const filas = ACTIVIDADES.filter(a => a.id !== "todas" && (celda.asig === "total" || asigDe(a.id) === celda.asig)).map(a => {
      const t = { ...a, ses: 0, resp: 0, ok: 0, ultima: null };
      fuente.forEach(x => { const d = x.act[a.id]; if (d) { t.ses += d.ses; t.resp += d.resp; t.ok += d.ok; if (!t.ultima || d.ultima > t.ultima) t.ultima = d.ultima; } });
      return t;
    });
    const resp = filas.reduce((n, f) => n + f.resp, 0), ok = filas.reduce((n, f) => n + f.ok, 0);
    return { nombre: celda.quien === "curso" ? "Todo el curso" : fuente[0].nombre, asigNombre: celda.asig === "total" ? "todas las asignaturas" : NOMBRE_ASIG[celda.asig], filas, resp, ok };
  }, [celda, control]);
  const detalle = useMemo(() => (quien === "todos" ? null : control.find(x => x.email === quien) || null), [control, quien]);

  const okSel = sel.filter(r => r.correcta).length;
  const personasSel = new Set(sel.map(r => ck(r.email))).size;
  const visibles = verTodas ? items : items.slice(0, 12);

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "4px 0" }}>
      <button onClick={onVolver} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", fontSize: 14, marginBottom: 14, padding: 0 }}>← Volver a asignaturas</button>
      <div style={{ textAlign: "center", marginBottom: 18 }}>
        <div style={{ fontSize: 38, marginBottom: 6 }}>📊</div>
        <div style={{ color: "#0f172a", fontSize: 20, fontWeight: 800 }}>Reporte</div>
        <div style={{ color: "#475569", fontSize: 13, marginTop: 4 }}>Uso, aciertos y errores del curso y de cada alumno · solo administradores</div>
      </div>

      {error && <div style={{ color: rojo, textAlign: "center", padding: 16 }}>{error}. ¿Ya ejecutaste supabase_respuestas.sql?</div>}
      {!error && rows === null && <div style={{ color: "#475569", textAlign: "center", padding: 24 }}>Cargando...</div>}

      {rows !== null && !error && (
        <>
          <div style={{ padding: "4px 0 6px" }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {TABS.map(t => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  style={{ flex: "0 0 auto", background: tab === t.id ? azul : "#0f172a", color: "white", border: `1px solid ${tab === t.id ? azul : border}`, borderRadius: 20, padding: "7px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                  {t.emoji} {t.label}{t.id === "resumen" && alertas.length > 0 && <span style={{ marginLeft: 6, background: rojo, color: "white", borderRadius: 10, padding: "1px 7px", fontSize: 11 }}>{alertas.length}</span>}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "6px 0 12px" }}>
            {tab === "errores" && (
              <select value={act} onChange={e => setAct(e.target.value)} style={selectStyle}>
                {ACTIVIDADES.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            )}
            {tab === "evolucion" && (
              <select value={evoAsig} onChange={e => setEvoAsig(e.target.value)} style={selectStyle}>
                <option value="total">Todas las asignaturas</option>
                {ASIGS.map(a => <option key={a} value={a}>{NOMBRE_ASIG[a]}</option>)}
              </select>
            )}
            {(tab === "errores" || tab === "actividad" || tab === "evolucion" || tab === "detalle") && (
              <select value={quien} onChange={e => setQuien(e.target.value)} style={selectStyle}>
                <option value="todos">Todo el curso</option>
                {alumnosTabla.map(a => <option key={a.email} value={a.email}>{a.nombre}</option>)}
              </select>
            )}
            <label style={{ color: "#475569", fontSize: 12, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={incluirAdmins} onChange={e => setIncluirAdmins(e.target.checked)} />
              Incluir pruebas de administradores y directivos (sin alumno asociado)
            </label>
            <label style={{ color: "#475569", fontSize: 12, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={incluirExternos} onChange={e => setIncluirExternos(e.target.checked)} />
              Incluir alumnos de otros cursos / hermanos
            </label>
          </div>

          {tab === "resumen" && (
            <>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Tile valor={`${resumen.conRegistro.length}/${control.length}`} label="alumnos con actividad" color={azul} />
                <Tile valor={resumen.activos7.length} label="activos esta semana" color={resumen.activos7.length ? verde : amarillo} />
                <Tile valor={tasaCurso.total.resp} label="respuestas" />
                <Tile valor={tasaCurso.total.resp ? `${pct(tasaCurso.total.ok, tasaCurso.total.resp)}%` : "—"} label="aciertos del curso" color={tasaCurso.total.resp ? colorAcierto(pct(tasaCurso.total.ok, tasaCurso.total.resp)) : "white"} />
                <Tile valor={fmtMin(control.reduce((n, x) => n + x.ms, 0))} label="práctica estimada del curso" />
                <Tile valor={fmt1(resumen.promResp)} label="respuestas por alumno por semana" color={azul} />
                <Tile valor={fmt1(resumen.promDias)} label="días activos por alumno por semana" color={azul} />
              </div>
              <div style={{ color: "#64748b", fontSize: 11, margin: "6px 2px 0" }}>Promedios por alumno con actividad, sobre las semanas (lunes a domingo) desde su primera práctica (máx. últimas {SEM_VENT}), contando las semanas sin práctica.</div>

              <Titulo>🚨 Alertas de baja sostenida</Titulo>
              {alertas.length === 0 ? (
                <div style={{ color: verde, fontSize: 13, padding: 8 }}>Sin alertas: nadie acumula {ALERTA_N} sesiones seguidas bajo {ALERTA_UMBRAL}% en una asignatura ✅</div>
              ) : (
                <div style={{ background: card, border: `2px solid ${rojo}`, borderRadius: 12, overflow: "hidden" }}>
                  {alertas.map(al => (
                    <button key={al.email + al.asig} onClick={() => { setQuien(al.email); setEvoAsig(al.asig); setTab("evolucion"); }}
                      style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: "pointer" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, color: "white", fontSize: 14 }}>
                        <span style={{ fontWeight: 700 }}>{al.nombre}</span>
                        <span style={{ color: "#fca5a5", fontWeight: 700, whiteSpace: "nowrap" }}>{NOMBRE_ASIG[al.asig]}</span>
                      </div>
                      <div style={{ color: muted, fontSize: 12, marginTop: 2 }}>Últimas {ALERTA_N} sesiones: {al.ult.map((p, i) => <span key={i}>{i > 0 ? " → " : ""}<b style={{ color: colorAcierto(p) }}>{p}%</b></span>)} · desde {fechaCorta(al.desde)}</div>
                    </button>
                  ))}
                </div>
              )}
              <div style={{ color: "#64748b", fontSize: 11, margin: "6px 2px 0" }}>Se marca cuando las últimas {ALERTA_N} sesiones de una asignatura (con al menos {ALERTA_MIN_RESP} respuestas cada una) quedan bajo {ALERTA_UMBRAL}%. Toca una fila para ver su evolución.</div>

              <Titulo>Aciertos del curso por asignatura</Titulo>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                {ASIGS.map(a => {
                  const c = tasaCurso[a];
                  return (
                    <button key={a} onClick={() => { if (c.resp) { setCelda({ quien: "curso", asig: a }); setTab("aciertos"); } }}
                      style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: c.resp ? "pointer" : "default", opacity: c.resp ? 1 : 0.5 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "white", fontSize: 14 }}>
                        <span style={{ fontWeight: 600 }}>{NOMBRE_ASIG[a]}</span>
                        <span style={{ fontWeight: 800, color: c.resp ? colorAcierto(pct(c.ok, c.resp)) : muted }}>{c.resp ? `${pct(c.ok, c.resp)}%` : "Sin actividad"} <span style={{ color: muted, fontSize: 11, fontWeight: 500 }}>{c.resp ? `(${c.resp} resp.)` : ""}</span></span>
                      </div>
                      {c.resp > 0 && <div style={{ height: 5, background: "#0f172a", borderRadius: 3, marginTop: 5 }}><div style={{ width: `${pct(c.ok, c.resp)}%`, height: "100%", background: colorAcierto(pct(c.ok, c.resp)), borderRadius: 3 }} /></div>}
                    </button>
                  );
                })}
              </div>

              <Titulo>🏆 Mejores rendimientos</Titulo>
              {filtrosDest}
              {destacados.top.length === 0 ? (
                <div style={{ color: "#475569", fontSize: 13, padding: 8 }}>
                  {destCrit === "aciertos" ? `Aún nadie suma ${DEST_MIN} respuestas en este período para calcular aciertos.` : "Sin actividad registrada en este período."}
                </div>
              ) : (
                <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                  {destacados.top.map(filaDest)}
                </div>
              )}
              <div style={{ color: "#64748b", fontSize: 11, margin: "6px 2px 0" }}>
                {destCrit === "aciertos" ? `Aciertos ÷ respuestas; entran quienes suman al menos ${DEST_MIN} respuestas. ` : ""}
                <button onClick={() => setTab("ranking")} style={{ background: "none", border: "none", color: azul, cursor: "pointer", padding: 0, fontSize: 11, textDecoration: "underline" }}>Ver el ranking completo</button>
              </div>

              <Titulo>⚠️ Sin practicar en los últimos 7 días</Titulo>
              {resumen.inactivos.length === 0 ? (
                <div style={{ color: verde, fontSize: 13, padding: 8 }}>Todos practicaron esta semana 🎉</div>
              ) : (
                <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                  {resumen.inactivos.map(x => (
                    <button key={x.email} onClick={() => { setQuien(x.email); setTab("actividad"); }}
                      style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 10, background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: "pointer", textAlign: "left" }}>
                      <span style={{ color: "white", fontSize: 14, fontWeight: 600 }}>{x.nombre}</span>
                      <span style={{ color: x.ultima ? muted : amarillo, fontSize: 12, whiteSpace: "nowrap" }}>{x.ultima ? `última vez ${fechaCorta(x.ultima)}` : "nunca ha practicado"}</span>
                    </button>
                  ))}
                </div>
              )}

              <Titulo>🤝 Quiénes necesitan más apoyo</Titulo>
              {resumen.apoyo.length === 0 ? (
                <div style={{ color: "#475569", fontSize: 13, padding: 8 }}>Aún no hay suficientes respuestas (mínimo 5 por alumno).</div>
              ) : (
                <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                  {resumen.apoyo.map(x => (
                    <button key={x.email} onClick={() => { setCelda({ quien: x.email, asig: "total" }); setTab("aciertos"); }}
                      style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 10, background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: "pointer", textAlign: "left" }}>
                      <span style={{ color: "white", fontSize: 14, fontWeight: 600 }}>{x.nombre}</span>
                      <span style={{ fontSize: 13, whiteSpace: "nowrap" }}><b style={{ color: colorAcierto(pct(x.ok, x.total)) }}>{pct(x.ok, x.total)}%</b> <span style={{ color: muted }}>({x.total} resp.)</span></span>
                    </button>
                  ))}
                </div>
              )}
              <div style={{ color: "#64748b", fontSize: 11, margin: "8px 2px 0" }}>Toca cualquier fila para ir al detalle.</div>
            </>
          )}

          {tab === "ranking" && (
          <>
          <Titulo>🏆 Ranking de rendimiento</Titulo>
          {filtrosDest}
          {destacados.todos.length === 0 ? (
            <div style={{ color: "#475569", fontSize: 13, padding: 12 }}>
              {destCrit === "aciertos" ? `Aún nadie suma ${DEST_MIN} respuestas en este período y asignatura.` : "Aún no hay actividad registrada en este período y asignatura."}
            </div>
          ) : (
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
              {destacados.todos.map(filaDest)}
            </div>
          )}
          {destacados.bajoMin.length > 0 && (
            <>
              <Titulo>Aún con pocas respuestas (menos de {DEST_MIN})</Titulo>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden", opacity: 0.85 }}>
                {destacados.bajoMin.map(x => (
                  <button key={x.email} onClick={() => { setQuien(x.email); setTab("detalle"); }}
                    style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 10, background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "9px 14px", cursor: "pointer", textAlign: "left" }}>
                    <span style={{ color: "white", fontSize: 14, fontWeight: 600 }}>{x.nombre}</span>
                    <span style={{ color: muted, fontSize: 12, whiteSpace: "nowrap" }}>{x.ok}/{x.resp} resp. · {x.p}%</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <div style={{ color: "#64748b", fontSize: 11, margin: "6px 2px 0" }}>
            {destacados.n} {destacados.n === 1 ? "persona practicó" : "personas practicaron"} en este período ({destacados.resp} respuestas). El ranking por aciertos exige al menos {DEST_MIN} respuestas, para que no gane quien contestó 2 y acertó 2. Toca una fila para ver su detalle.
          </div>
          </>
          )}

          {tab === "detalle" && (
          <>
          <Titulo>🧾 Detalle por alumno y asignatura</Titulo>
          <div style={{ color: "#64748b", fontSize: 11, margin: "0 2px 8px" }}>
            Elige un alumno arriba para ver su ficha, o deja "Todo el curso". Los promedios semanales se calculan sobre las semanas (lunes a domingo) desde su primera práctica (máx. últimas {SEM_VENT}), contando las semanas sin práctica.
          </div>
          {!ficha ? (
            <div style={{ color: "#475569", fontSize: 13, padding: 12 }}>Aún no hay respuestas registradas para esta selección.</div>
          ) : (
            <>
              <div style={{ color: "#0f172a", fontSize: 16, fontWeight: 800, margin: "4px 2px 8px" }}>
                {ficha.nombre}{ficha.curso && <span style={{ color: "#475569", fontSize: 12, fontWeight: 600 }}> · {ficha.n} {ficha.n === 1 ? "alumno con actividad" : "alumnos con actividad"} · promedios por alumno</span>}
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Tile valor={`${pct(ficha.ok, ficha.resp)}%`} label={`aciertos (${ficha.ok}/${ficha.resp})`} color={colorAcierto(pct(ficha.ok, ficha.resp))} />
                <Tile valor={fmt1(ficha.promResp)} label="respuestas por semana" color={azul} />
                <Tile valor={fmt1(ficha.promDias)} label="días activos por semana" color={azul} />
                <Tile valor={`~${fmtMin(ficha.ms)}`} label={ficha.curso ? "práctica estimada total" : "tiempo de práctica estimado"} />
                {!ficha.curso && <Tile valor={ficha.nDias} label={ficha.nDias === 1 ? "día con actividad" : "días con actividad"} />}
                {!ficha.curso && <Tile valor={ficha.ultima ? fechaHora(ficha.ultima) : "—"} label="última actividad" />}
              </div>

              {(() => {
                const mx = Math.max(1, ...ficha.semanas.map(w => w.resp));
                return (
                  <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "10px 12px", marginTop: 12 }}>
                    <div style={{ color: "white", fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Uso por semana · respuestas (últimas 8 semanas)</div>
                    <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 84 }}>
                      {ficha.semanas.map((w, i) => (
                        <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                          <div style={{ color: w.resp ? "#cbd5e1" : "#475569", fontSize: 10, fontWeight: 700 }}>{w.resp}</div>
                          <div style={{ width: "100%", maxWidth: 34, height: `${Math.max(3, (w.resp / mx) * 58)}px`, background: w.resp ? azul : "#334155", borderRadius: 3, opacity: i === 7 ? 0.7 : 1 }} />
                          <div style={{ color: muted, fontSize: 9, marginTop: 2 }}>{fechaCorta(w.ini)}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ color: "#64748b", fontSize: 10, marginTop: 4 }}>Cada barra es una semana (fecha = lunes). La última semana aún está en curso.</div>
                  </div>
                );
              })()}

              <Titulo>Por asignatura</Titulo>
              {ficha.curso && <div style={{ color: "#64748b", fontSize: 11, margin: "-4px 2px 8px" }}>Elige un alumno arriba para ver cómo le fue en cada sesión de práctica.</div>}
              {ficha.asig.filter(g => g.resp > 0).map(g => {
                const c = tasaCurso[g.a];
                return (
                  <div key={g.a} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "12px 14px", marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div>
                        <div style={{ color: "white", fontSize: 15, fontWeight: 800 }}>{NOMBRE_ASIG[g.a]}</div>
                        <div style={{ color: muted, fontSize: 11 }}>{g.ok}/{g.resp} resp. · {g.ses} {g.ses === 1 ? "sesión" : "sesiones"} · ~{fmtMin(g.ms)} · última {fechaHora(g.ultima)}</div>
                      </div>
                      <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ color: colorAcierto(g.p), fontSize: 22, fontWeight: 900 }}>{g.p}%</div>
                        {!ficha.curso && c.resp > 0 && <div style={{ color: muted, fontSize: 11 }}>curso: {pct(c.ok, c.resp)}%</div>}
                      </div>
                    </div>
                    <div style={{ height: 5, background: "#0f172a", borderRadius: 3, margin: "8px 0" }}>
                      <div style={{ width: `${g.p}%`, height: "100%", background: colorAcierto(g.p), borderRadius: 3 }} />
                    </div>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", color: muted, fontSize: 12 }}>
                      <span>Resp. por semana: <b style={{ color: azul }}>{fmt1(g.promResp)}</b></span>
                      <span>Días activos por semana: <b style={{ color: azul }}>{fmt1(g.promDias)}</b></span>
                      <span>Dominadas: <b style={{ color: verde }}>{g.dominados}</b></span>
                      <span>Por reforzar: <b style={{ color: g.pendientes ? amarillo : verde }}>{g.pendientes}</b></span>
                    </div>
                    {g.mejor && (
                      <div style={{ color: muted, fontSize: 12, marginTop: 6 }}>
                        Mejor actividad: <b style={{ color: "#cbd5e1" }}>{g.mejor.label.replace(/^[^·]*· /, "")}</b> <span style={{ color: colorAcierto(pct(g.mejor.ok, g.mejor.resp)) }}>({pct(g.mejor.ok, g.mejor.resp)}%)</span>
                        {" · "}A mejorar: <b style={{ color: "#cbd5e1" }}>{g.peor.label.replace(/^[^·]*· /, "")}</b> <span style={{ color: colorAcierto(pct(g.peor.ok, g.peor.resp)) }}>({pct(g.peor.ok, g.peor.resp)}%)</span>
                      </div>
                    )}
                    {!ficha.curso && g.sesiones.length > 0 && (() => {
                      const ses = g.sesiones, cron = ses.slice().reverse();
                      const val = ses.filter(z => z.resp >= 3);
                      const prom = val.length ? Math.round(val.reduce((n, z) => n + pct(z.ok, z.resp), 0) / val.length) : null;
                      const mejorS = val.length ? val.reduce((m, z) => (pct(z.ok, z.resp) > pct(m.ok, m.resp) ? z : m), val[0]) : null;
                      const todas = !!histTodas[g.a];
                      const lista = todas ? ses : ses.slice(0, 5);
                      const labelAct = (id) => (ACTIVIDADES.find(a => a.id === id)?.label || id).replace(/^[^·]*· /, "");
                      return (
                        <div style={{ marginTop: 8, borderTop: `1px solid ${border}`, paddingTop: 6 }}>
                          <div style={{ color: muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>Cómo le fue en cada sesión de práctica</div>
                          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", color: muted, fontSize: 12, margin: "4px 0" }}>
                            <span>Sesiones: <b style={{ color: "#cbd5e1" }}>{ses.length}</b></span>
                            {prom !== null && <span>Promedio por sesión: <b style={{ color: colorAcierto(prom) }}>{prom}%</b></span>}
                            {mejorS && <span>Mejor: <b style={{ color: colorAcierto(pct(mejorS.ok, mejorS.resp)) }}>{pct(mejorS.ok, mejorS.resp)}%</b> ({fechaCorta(mejorS.inicio)})</span>}
                            <span>Última: <b style={{ color: colorAcierto(pct(ses[0].ok, ses[0].resp)) }}>{pct(ses[0].ok, ses[0].resp)}%</b></span>
                          </div>
                          <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 40, margin: "4px 0 6px" }} aria-label="Resultado de cada sesión, de la más antigua a la más reciente">
                            {cron.slice(-20).map((z, i) => (
                              <div key={i} title={`${fechaCorta(z.inicio)} · ${z.ok}/${z.resp}`} style={{ flex: 1, maxWidth: 18, height: `${Math.max(4, pct(z.ok, z.resp) * 0.38)}px`, background: colorAcierto(pct(z.ok, z.resp)), borderRadius: 2, opacity: z.resp >= 3 ? 1 : 0.4 }} />
                            ))}
                          </div>
                          {lista.map((z, i) => (
                            <div key={z.inicio + z.act + i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "3px 0", fontSize: 12, opacity: z.resp >= 3 ? 1 : 0.55 }}>
                              <span style={{ color: "#cbd5e1", flex: 1, minWidth: 0 }}><span style={{ color: muted }}>{fechaHora(z.inicio)}</span> · {labelAct(z.act)}</span>
                              <span style={{ whiteSpace: "nowrap" }}><span style={{ color: muted }}>{z.ok}/{z.resp}</span> <b style={{ color: colorAcierto(pct(z.ok, z.resp)) }}>{pct(z.ok, z.resp)}%</b></span>
                            </div>
                          ))}
                          {ses.length > 5 && (
                            <button onClick={() => setHistTodas(h => ({ ...h, [g.a]: !todas }))} style={{ background: "none", border: "none", color: azul, cursor: "pointer", padding: 0, fontSize: 12, textDecoration: "underline", marginTop: 2 }}>
                              {todas ? "Ver menos" : `Ver las ${ses.length} sesiones`}
                            </button>
                          )}
                          <div style={{ color: "#64748b", fontSize: 10, marginTop: 2 }}>Una sesión es un bloque de respuestas seguidas en una actividad. Las de menos de 3 respuestas se ven atenuadas y no entran al promedio por sesión.</div>
                        </div>
                      );
                    })()}
                    {g.errores.length > 0 && (
                      <div style={{ marginTop: 8, borderTop: `1px solid ${border}`, paddingTop: 6 }}>
                        <div style={{ color: muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>Errores más frecuentes</div>
                        {g.errores.map(it => {
                          const corr = respuestaCorrecta(it.item);
                          return (
                            <div key={it.item} style={{ padding: "5px 0", fontSize: 12 }}>
                              <div style={{ color: "white" }}>{it.etiqueta} <span style={{ color: "#fca5a5", fontWeight: 700 }}>· falló {it.errores} de {it.intentos}</span></div>
                              {corr && <div style={{ color: verde, fontWeight: 700 }}>✓ {corr}</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap" }}>
                      <button onClick={() => { setEvoAsig(g.a); setTab("evolucion"); }} style={{ background: "none", border: "none", color: azul, cursor: "pointer", padding: 0, fontSize: 12, textDecoration: "underline" }}>Ver evolución</button>
                      <button onClick={() => { setAct("todas"); setTab("errores"); }} style={{ background: "none", border: "none", color: azul, cursor: "pointer", padding: 0, fontSize: 12, textDecoration: "underline" }}>Ver todos los errores</button>
                    </div>
                  </div>
                );
              })}
              {ficha.asig.some(g => g.resp === 0) && (
                <div style={{ color: "#64748b", fontSize: 12, margin: "4px 2px" }}>
                  Sin actividad en: {ficha.asig.filter(g => g.resp === 0).map(g => NOMBRE_ASIG[g.a]).join(", ")}.
                </div>
              )}
            </>
          )}
          </>
          )}

          {tab === "aciertos" && (
          <>
          <Titulo>🎯 Tasa de aciertos · por alumno y por asignatura</Titulo>
          <div style={{ color: "#64748b", fontSize: 11, margin: "0 2px 8px" }}>
            Aciertos ÷ respuestas registradas (cada intento cuenta). Entre paréntesis, el número de respuestas. <b>Toca un porcentaje</b> para ver la tasa por actividad, o el nombre para ver el detalle del alumno.
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
            <span style={{ color: "#475569", fontSize: 12 }}>Orden por tasa total:</span>
            {[["desc", "Mayor a menor"], ["asc", "Menor a mayor"]].map(([k, l]) => (
              <button key={k} onClick={() => setOrdAc(k)} style={{ background: ordAc === k ? azul : "#0f172a", color: "white", border: `1px solid ${ordAc === k ? azul : border}`, borderRadius: 20, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{l}</button>
            ))}
          </div>
          {tablaAciertos.length === 0 ? (
            <div style={{ color: "#475569", fontSize: 13, padding: 12 }}>Aún no hay respuestas registradas.</div>
          ) : (
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, color: "white", minWidth: 560 }}>
                <thead>
                  <tr style={{ color: muted, textAlign: "center" }}>
                    <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 700 }}>Alumno</th>
                    <th style={{ padding: "8px 6px", fontWeight: 700 }}>Total</th>
                    {ASIGS.map(a => <th key={a} style={{ padding: "8px 6px", fontWeight: 700 }}>{NOMBRE_ASIG[a].replace("Naturales", "").trim()}</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: "#0f172a", fontWeight: 800 }}>
                    <td style={{ padding: "8px 12px" }}>Todo el curso</td>
                    {["total", ...ASIGS].map(k => {
                      const c = tasaCurso[k];
                      const sel = celda && celda.quien === "curso" && celda.asig === k;
                      return <td key={k} onClick={() => c.resp && setCelda(sel ? null : { quien: "curso", asig: k })} style={{ textAlign: "center", padding: "8px 6px", cursor: c.resp ? "pointer" : "default", outline: sel ? `2px solid ${azul}` : "none", outlineOffset: -2, color: c.resp ? colorAcierto(pct(c.ok, c.resp)) : muted }}>{c.resp ? `${pct(c.ok, c.resp)}%` : "—"}<div style={{ color: muted, fontSize: 10, fontWeight: 500 }}>({c.resp})</div></td>;
                    })}
                  </tr>
                  {tablaAciertos.map(x => (
                    <tr key={x.email} style={{ borderTop: `1px solid ${border}` }}>
                      <td onClick={() => setQuien(x.email)} style={{ padding: "7px 12px", fontWeight: 600, cursor: "pointer" }}>{x.nombre}</td>
                      <td onClick={() => setCelda(celda && celda.quien === x.email && celda.asig === "total" ? null : { quien: x.email, asig: "total" })} style={{ textAlign: "center", padding: "7px 6px", fontWeight: 800, cursor: "pointer", outline: celda && celda.quien === x.email && celda.asig === "total" ? `2px solid ${azul}` : "none", outlineOffset: -2, color: colorAcierto(pct(x.ok, x.total)) }}>{pct(x.ok, x.total)}%<div style={{ color: muted, fontSize: 10, fontWeight: 500 }}>({x.total})</div></td>
                      {ASIGS.map(a => {
                        const g = x.asig[a];
                        const sel = celda && celda.quien === x.email && celda.asig === a;
                        return <td key={a} onClick={() => g.resp && setCelda(sel ? null : { quien: x.email, asig: a })} style={{ textAlign: "center", padding: "7px 6px", cursor: g.resp ? "pointer" : "default", outline: sel ? `2px solid ${azul}` : "none", outlineOffset: -2, color: g.resp ? colorAcierto(pct(g.ok, g.resp)) : "#475569", fontWeight: 700 }}>{g.resp ? `${pct(g.ok, g.resp)}%` : "—"}{g.resp > 0 && <div style={{ color: muted, fontSize: 10, fontWeight: 500 }}>({g.resp})</div>}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {detalleCelda && (
            <div style={{ background: card, border: `2px solid ${azul}`, borderRadius: 12, marginTop: 10, overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${border}` }}>
                <div>
                  <div style={{ color: "white", fontSize: 14, fontWeight: 800 }}>{detalleCelda.nombre}</div>
                  <div style={{ color: muted, fontSize: 12 }}>Aciertos por actividad · {detalleCelda.asigNombre}</div>
                </div>
                <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <div style={{ color: colorAcierto(pct(detalleCelda.ok, detalleCelda.resp)), fontSize: 20, fontWeight: 900 }}>{pct(detalleCelda.ok, detalleCelda.resp)}%</div>
                  <div style={{ color: muted, fontSize: 11 }}>{detalleCelda.ok}/{detalleCelda.resp} resp.</div>
                </div>
                <button onClick={() => setCelda(null)} aria-label="Cerrar" style={{ background: "none", border: "none", color: muted, fontSize: 18, cursor: "pointer", padding: 0, lineHeight: 1 }}>✕</button>
              </div>
              {detalleCelda.filas.map(f => (
                <div key={f.id} style={{ padding: "8px 14px", borderBottom: `1px solid ${border}`, opacity: f.resp ? 1 : 0.45 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                    <span style={{ color: "white", fontSize: 13, flex: 1, minWidth: 0 }}>{f.label}</span>
                    <span style={{ fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", color: f.resp ? colorAcierto(pct(f.ok, f.resp)) : muted }}>{f.resp ? `${pct(f.ok, f.resp)}%` : "Sin actividad"}</span>
                  </div>
                  {f.resp > 0 && (
                    <>
                      <div style={{ height: 5, background: "#0f172a", borderRadius: 3, margin: "5px 0 3px" }}>
                        <div style={{ width: `${pct(f.ok, f.resp)}%`, height: "100%", background: colorAcierto(pct(f.ok, f.resp)), borderRadius: 3 }} />
                      </div>
                      <div style={{ color: muted, fontSize: 11 }}>{f.ok}/{f.resp} resp. · {f.ses} {f.ses === 1 ? "sesión" : "sesiones"} · última {fechaHora(f.ultima)}</div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          </>
          )}

          {tab === "evolucion" && (
          <>
            <div style={{ color: "#64748b", fontSize: 11, margin: "0 2px 8px" }}>
              Tasa de aciertos semana a semana (lunes a domingo), últimas 12 semanas. Entre paréntesis, respuestas de la semana. La línea punteada marca el {ALERTA_UMBRAL}%.
            </div>
            {evo.semanas.length === 0 ? (
              <div style={{ color: "#475569", fontSize: 13, padding: 12 }}>Aún no hay respuestas registradas para esta selección.</div>
            ) : (() => {
              const W = 380, H = 190, pl = 34, pr = 12, pt = 12, pb = 42;
              const n = evo.semanas.length;
              const xs = (i) => pl + (n === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1));
              const ys = (v) => pt + (1 - v / 100) * (H - pt - pb);
              const pts = evo.semanas.map((w, i) => (w.p === null ? null : [xs(i), ys(w.p), w]));
              const segs = []; let seg = [];
              pts.forEach(q => { if (q) seg.push(q); else { if (seg.length) segs.push(seg); seg = []; } }); if (seg.length) segs.push(seg);
              const con = evo.semanas.filter(w => w.p !== null);
              const ult = con[con.length - 1], ant = con[con.length - 2];
              const dif = ult && ant ? ult.p - ant.p : null;
              const paso = n > 8 ? 2 : 1;
              return (
                <>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                    <Tile valor={`${pct(evo.ok, evo.total)}%`} label={`aciertos del período (${evo.ok}/${evo.total})`} color={colorAcierto(pct(evo.ok, evo.total))} />
                    <Tile valor={dif === null ? "—" : `${dif > 0 ? "▲ +" : dif < 0 ? "▼ " : "= "}${dif} pts`} label="vs. semana anterior con datos" color={dif === null ? "white" : dif > 0 ? verde : dif < 0 ? rojo : amarillo} />
                  </div>
                  <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "10px 6px 4px" }}>
                    <div style={{ color: "white", fontSize: 13, fontWeight: 700, margin: "0 8px 4px" }}>{quien === "todos" ? "Todo el curso" : nombre(quien)} · {evoAsig === "total" ? "todas las asignaturas" : NOMBRE_ASIG[evoAsig]}</div>
                    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Evolución semanal de la tasa de aciertos">
                      {[0, 50, 100].map(v => (
                        <g key={v}>
                          <line x1={pl} x2={W - pr} y1={ys(v)} y2={ys(v)} stroke={v === ALERTA_UMBRAL ? rojo : border} strokeWidth={1} strokeDasharray={v === ALERTA_UMBRAL ? "4 4" : "0"} opacity={v === ALERTA_UMBRAL ? 0.8 : 0.6} />
                          <text x={pl - 6} y={ys(v) + 4} textAnchor="end" fontSize="10" fill={muted}>{v}%</text>
                        </g>
                      ))}
                      {segs.map((sg, i) => sg.length > 1 && <polyline key={i} points={sg.map(q => `${q[0]},${q[1]}`).join(" ")} fill="none" stroke={azul} strokeWidth={2.5} strokeLinejoin="round" />)}
                      {pts.map((q, i) => q && (
                        <g key={i}>
                          <circle cx={q[0]} cy={q[1]} r={5} fill={colorAcierto(q[2].p)} stroke="#0f172a" strokeWidth={1.5} />
                          <text x={i === 0 && n > 1 ? q[0] + 6 : q[0]} y={q[1] - 9} textAnchor={i === 0 && n > 1 ? "start" : "middle"} fontSize="10" fontWeight="700" fill="white">{q[2].p}</text>
                        </g>
                      ))}
                      {evo.semanas.map((w, i) => (i % paso === 0 || i === n - 1) && (
                        <g key={w.k}>
                          <text x={xs(i)} y={H - 24} textAnchor="middle" fontSize="9" fill={muted}>{w.fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" })}</text>
                          <text x={xs(i)} y={H - 12} textAnchor="middle" fontSize="9" fill="#64748b">({w.resp})</text>
                        </g>
                      ))}
                    </svg>
                  </div>
                  <div style={{ color: "#64748b", fontSize: 11, margin: "6px 2px 0" }}>Las semanas sin práctica quedan sin punto (la línea se corta). Elige un alumno o una asignatura arriba para comparar.</div>
                </>
              );
            })()}
          </>
          )}

          {tab === "actividad" && (
          <>
          <Titulo>📅 Control de actividad · cuántas veces y cuándo</Titulo>
          <div style={{ color: "#64748b", fontSize: 11, margin: "0 2px 8px" }}>
            Una <b>sesión</b> es un bloque de respuestas seguidas en una actividad (se corta tras 30 min sin responder). Se deduce de las respuestas registradas: si alguien abre una actividad y no responde nada, no queda registro. Elige un alumno para ver su detalle. El <b>tiempo</b> es una estimación: suma los intervalos entre respuestas seguidas (máx. 2 min por pregunta) y 15 s por sesión; no mide cuánto tiempo estuvo la pantalla abierta.
          </div>
          {quien === "todos" ? (
            <>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
                <span style={{ color: "#475569", fontSize: 12 }}>Ordenar por:</span>
                {[["ultima", "Última actividad"], ["sesiones", "Más sesiones"], ["sinActividad", "Menos sesiones"], ["nombre", "Nombre"]].map(([k, l]) => (
                  <button key={k} onClick={() => setOrdenCtl(k)} style={{ background: ordenCtl === k ? azul : "#0f172a", color: "white", border: `1px solid ${ordenCtl === k ? azul : border}`, borderRadius: 20, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{l}</button>
                ))}
              </div>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                {control.length === 0 && <div style={{ color: muted, padding: 14, fontSize: 13 }}>Aún no hay actividad registrada.</div>}
                {control.map(x => (
                  <button key={x.email} onClick={() => setQuien(x.email)}
                    style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "10px 14px", cursor: "pointer" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                      <span style={{ color: "white", fontSize: 14, fontWeight: 600 }}>{x.nombre}</span>
                      <span style={{ color: x.ses ? azul : amarillo, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>
                        {x.ses ? `${x.ses} ${x.ses === 1 ? "sesión" : "sesiones"} · ${x.nDias} ${x.nDias === 1 ? "día" : "días"}` : "Sin actividad registrada"}
                        {x.total > 0 && <span style={{ color: colorAcierto(pct(x.ok, x.total)) }}> · {pct(x.ok, x.total)}% aciertos</span>}
                      </span>
                    </div>
                    {x.ses > 0 && (
                      <div style={{ color: muted, fontSize: 11, marginTop: 3, display: "flex", flexWrap: "wrap", gap: "2px 12px" }}>
                        <span>Última: <b style={{ color: "#cbd5e1" }}>{fechaHora(x.ultima)}</b></span>
                        <span>⏱ <b style={{ color: "#cbd5e1" }}>~{fmtMin(x.ms)}</b></span>
                        {ASIGS.filter(a => x.asig[a].ses > 0).map(a => (
                          <span key={a}>{NOMBRE_ASIG[a]}: <b style={{ color: "#cbd5e1" }}>{x.asig[a].ses} ses.</b> · ~{fmtMin(x.asig[a].ms)} · {fechaCorta(x.asig[a].ultima)} · <span style={{ color: colorAcierto(pct(x.asig[a].ok, x.asig[a].resp)) }}>{pct(x.asig[a].ok, x.asig[a].resp)}%</span></span>
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </>
          ) : detalle ? (
            <>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Tile valor={detalle.ses} label={detalle.ses === 1 ? "sesión" : "sesiones"} color={azul} />
                <Tile valor={detalle.nDias} label={detalle.nDias === 1 ? "día con actividad" : "días con actividad"} />
                <Tile valor={detalle.ultima ? fechaHora(detalle.ultima) : "—"} label="última actividad" />
                <Tile valor={`~${fmtMin(detalle.ms)}`} label="tiempo de práctica estimado" />
                <Tile valor={detalle.total ? `${pct(detalle.ok, detalle.total)}%` : "—"} label={`tasa de aciertos (${detalle.ok}/${detalle.total})`} color={detalle.total ? colorAcierto(pct(detalle.ok, detalle.total)) : "white"} />
              </div>
              <div style={{ color: "#0f172a", fontWeight: 700, margin: "14px 0 6px", fontSize: 14 }}>{detalle.nombre} · por actividad</div>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                {ACTIVIDADES.filter(a => a.id !== "todas").map(a => {
                  const d = detalle.act[a.id];
                  return (
                    <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 14px", borderBottom: `1px solid ${border}`, opacity: d ? 1 : 0.5 }}>
                      <span style={{ color: "white", fontSize: 13, flex: 1, minWidth: 0 }}>{a.label}</span>
                      <span style={{ color: muted, fontSize: 12, textAlign: "right", whiteSpace: "nowrap" }}>
                        {d ? <><b style={{ color: azul }}>{d.ses} {d.ses === 1 ? "vez" : "veces"}</b> · ~{fmtMin(d.ms)} · {d.resp} resp. · <span style={{ color: colorAcierto(pct(d.ok, d.resp)) }}>{pct(d.ok, d.resp)}%</span> · {fechaHora(d.ultima)}</> : "Sin actividad"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ color: "#0f172a", fontWeight: 700, margin: "14px 0 6px", fontSize: 14 }}>Días de mayor actividad por asignatura</div>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                {ASIGS.map(a => {
                  const g = detalle.asig[a];
                  if (!g.resp) return (
                    <div key={a} style={{ padding: "10px 14px", borderBottom: `1px solid ${border}`, opacity: 0.5, color: muted, fontSize: 13 }}>{NOMBRE_ASIG[a]} · sin actividad</div>
                  );
                  const top = Object.entries(g.dias).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? 1 : -1)).slice(0, 3);
                  const maxSem = Math.max(...g.sem);
                  const mejor = g.sem.indexOf(maxSem);
                  return (
                    <div key={a} style={{ padding: "10px 14px", borderBottom: `1px solid ${border}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, color: "white", fontSize: 14 }}>
                        <span style={{ fontWeight: 700 }}>{NOMBRE_ASIG[a]}</span>
                        <span style={{ color: muted, fontSize: 12 }}>{g.ses} {g.ses === 1 ? "sesión" : "sesiones"} · ~{fmtMin(g.ms)} · {g.resp} resp. · <b style={{ color: colorAcierto(pct(g.ok, g.resp)) }}>{pct(g.ok, g.resp)}% aciertos</b> · {Object.keys(g.dias).length} {Object.keys(g.dias).length === 1 ? "día" : "días"}</span>
                      </div>
                      <div style={{ color: muted, fontSize: 12, marginTop: 4 }}>
                        Más activo: {top.map(([d, n], i) => <span key={d}>{i > 0 ? " · " : ""}<b style={{ color: "#cbd5e1" }}>{fechaDia(d)}</b> ({n})</span>)}
                      </div>
                      <div style={{ color: muted, fontSize: 12, marginTop: 2 }}>Suele practicar los <b style={{ color: "#cbd5e1" }}>{/s$/.test(DIAS_SEM[mejor]) ? DIAS_SEM[mejor] : DIAS_SEM[mejor] + "s"}</b></div>
                      <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 36, marginTop: 6 }}>
                        {[1, 2, 3, 4, 5, 6, 0].map(i => (
                          <div key={i} title={`${DIAS_SEM[i]}: ${g.sem[i]} resp.`} style={{ flex: 1, textAlign: "center" }}>
                            <div style={{ height: Math.max(2, Math.round((g.sem[i] / (maxSem || 1)) * 24)), background: i === mejor ? azul : "#475569", borderRadius: 2 }} />
                            <div style={{ color: muted, fontSize: 9, marginTop: 1 }}>{DIAS_SEM[i].slice(0, 1).toUpperCase()}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ textAlign: "center", marginTop: 10 }}>
                <button onClick={() => setQuien("todos")} style={{ background: "none", border: "none", color: azul, cursor: "pointer", fontWeight: 600 }}>← Volver a todo el curso</button>
              </div>
            </>
          ) : (
            <div style={{ color: "#475569", fontSize: 13, padding: 12 }}>Sin actividad registrada para esta persona.</div>
          )}
          </>
          )}

          {tab === "errores" && (
          <>
          {base.length === 0 ? (
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 24, textAlign: "center", color: muted }}>
              Aún no hay respuestas registradas. Los datos se guardan desde que se publicó esta versión, cada vez que un alumno responde una actividad.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Tile valor={sel.length} label="respuestas" />
                <Tile valor={`${pct(okSel, sel.length)}%`} label="de aciertos" color={colorAcierto(pct(okSel, sel.length))} />
                <Tile valor={personasSel} label={personasSel === 1 ? "persona" : "personas"} />
              </div>

              <Titulo>Lo que más cuesta {quien === "todos" ? "al curso" : `a ${nombre(quien)}`}</Titulo>
              {items.length === 0 ? (
                <div style={{ color: verde, padding: 12 }}>Sin errores registrados en esta selección 🎉</div>
              ) : (
                <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                  {visibles.map(x => {
                    const p = pct(x.errores, x.intentos);
                    const confs = Object.entries(x.confusiones).sort((a, b) => b[1] - a[1]).slice(0, 3);
                    const correcta = respuestaCorrecta(x.item);
                    return (
                      <div key={x.item} style={{ padding: "10px 14px", borderBottom: `1px solid ${border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, color: "white", fontSize: 14 }}>
                          <span style={{ fontWeight: 600 }}>{x.etiqueta}</span>
                          <span style={{ color: rojo, fontWeight: 700, whiteSpace: "nowrap" }}>{x.errores} de {x.intentos} · {p}%</span>
                        </div>
                        <div style={{ height: 6, background: "#0f172a", borderRadius: 3, margin: "6px 0 2px" }}>
                          <div style={{ width: `${p}%`, height: "100%", background: rojo, borderRadius: 3 }} />
                        </div>
                        {correcta && <div style={{ color: verde, fontSize: 13, fontWeight: 700, marginTop: 4 }}>✓ Respuesta correcta: {correcta}</div>}
                        {confs.length > 0 && <div style={{ color: muted, fontSize: 12, marginTop: 2 }}>Suelen marcar: {confs.map(([t, n], i) => <span key={t}>{i > 0 ? " · " : ""}<b style={{ color: "#fca5a5" }}>{t}</b> ({n})</span>)}</div>}
                      </div>
                    );
                  })}
                  {items.length > 12 && (
                    <button onClick={() => setVerTodas(v => !v)} style={{ width: "100%", background: "none", border: "none", color: azul, padding: 10, cursor: "pointer", fontWeight: 600 }}>
                      {verTodas ? "Ver menos" : `Ver las ${items.length} con errores`}
                    </button>
                  )}
                </div>
              )}

              <Titulo>Por alumno</Titulo>
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden" }}>
                {alumnosTabla.map(a => (
                  <button key={a.email} onClick={() => setQuien(a.email)}
                    style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: quien === a.email ? "#0f172a" : "transparent", border: "none", borderBottom: `1px solid ${border}`, padding: "10px 14px", cursor: "pointer", textAlign: "left" }}>
                    <span style={{ color: "white", fontSize: 14, fontWeight: 600 }}>{a.nombre}</span>
                    <span style={{ display: "flex", gap: 14, fontSize: 13, whiteSpace: "nowrap" }}>
                      <span style={{ color: muted }}>{a.total} resp.</span>
                      <span style={{ color: colorAcierto(a.p), fontWeight: 700 }}>{a.p}%</span>
                      <span style={{ color: a.pend ? amarillo : verde }}>{a.pend} por reforzar</span>
                    </span>
                  </button>
                ))}
              </div>
              {quien !== "todos" && (
                <div style={{ textAlign: "center", marginTop: 10 }}>
                  <button onClick={() => setQuien("todos")} style={{ background: "none", border: "none", color: azul, cursor: "pointer", fontWeight: 600 }}>← Volver a todo el curso</button>
                </div>
              )}
            </>
          )}
          </>
          )}
        </>
      )}
    </div>
  );
}
