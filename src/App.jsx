// TEST-CHANGE-123
import { useState, useEffect, useRef } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "./supabase.js";
import Paseos from "./paseos.jsx";
import Archivos from "./archivos.jsx";
import Aprendo from "./aprendo/Aprendo.jsx";
import { PermisosContext, crearPuede, CATALOGO } from "./aprendo/permisos.js";
import * as XLSX from "xlsx";

// ── Date format helpers ──────────────────────────────────────────────────────
// Internal: YYYY-MM-DD, Display/input: DD-MM-YYYY
const toDisplay = (iso) => {
  if (!iso) return "";
  const [y,m,d] = iso.split("-");
  if (!y||!m||!d) return iso;
  return `${d}-${m}-${y}`;
};
const toISO = (display) => {
  if (!display) return "";
  const parts = display.replace(/\//g,"-").split("-");
  if (parts.length !== 3) return display;
  if (parts[0].length === 4) return display; // already ISO
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};
// Solo se tipean números: los guiones se agregan solos (DD-MM-AAAA). Al completar 10 caracteres y ser una fecha real, se guarda como YYYY-MM-DD.
const fmtFecha = (txt) => {
  let t = String(txt || "").trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);           // si pegan una fecha ISO
  if (iso) t = `${iso[3]}${iso[2]}${iso[1]}`;
  const d = t.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}-${d.slice(2)}`;
  return `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}`;
};
const fechaValida = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return false;
  const y = +m[1], mo = +m[2], da = +m[3];
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12) return false;
  return da >= 1 && da <= new Date(y, mo, 0).getDate();
};
const DateInput = ({ value, onChange, placeholder="DD-MM-AAAA" }) => {
  const [txt, setTxt] = useState(toDisplay(value));
  const [invalida, setInvalida] = useState(false);
  const ultimo = useRef(value || "");
  useEffect(() => {
    if ((value || "") !== ultimo.current) { ultimo.current = value || ""; setTxt(toDisplay(value)); setInvalida(false); }
  }, [value]);
  const cambiar = (e) => {
    const t = fmtFecha(e.target.value);
    setTxt(t);
    if (t === "") { setInvalida(false); ultimo.current = ""; onChange(""); return; }
    if (t.length === 10) {
      const iso = toISO(t);
      if (fechaValida(iso)) { setInvalida(false); ultimo.current = iso; onChange(iso); }
      else setInvalida(true);
    } else setInvalida(false);
  };
  const alSalir = () => { setTxt(toDisplay(ultimo.current)); setInvalida(false); };  // si quedó incompleta, vuelve a la última fecha válida
  return (
    <>
      <Input value={txt} onChange={cambiar} onBlur={alSalir} placeholder={placeholder} maxLength={10} inputMode="numeric" />
      {invalida && <div style={{ color: "#dc2626", fontSize: 11, marginTop: 4 }}>Fecha no válida. Se mantiene la anterior.</div>}
    </>
  );
};

// ── localStorage fallback (session only) ─────────────────────────────────────
const S = {
  get(k) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  },
};

// ── Supabase DB helpers ───────────────────────────────────────────────────────
const DB = {
  async getAll(table) {
    try {
      const { data, error } = await supabase.from(table).select('*');
      if (error) throw error;
      return data || [];
    } catch { return null; }
  },
  async upsert(table, rows) {
    try {
      const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return true;
    } catch { return false; }
  },
  async upsertPK(table, rows, pk) {
    try {
      const { error } = await supabase.from(table).upsert(rows, { onConflict: pk });
      if (error) throw error;
      return true;
    } catch { return false; }
  },
  async deleteRow(table, match) {
    try {
      let q = supabase.from(table).delete();
      for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
      const { error } = await q;
      if (error) throw error;
      return true;
    } catch { return false; }
  },
  async getConfig(key) {
    try {
      const { data } = await supabase.from('configuracion').select('valor').eq('clave', key).single();
      return data?.valor ?? null;
    } catch { return null; }
  },
  async setConfig(key, value) {
    try {
      const { error } = await supabase.from('configuracion').upsert({ clave: key, valor: value }, { onConflict: 'clave' });
      if (error) throw error;
      return true;
    } catch { return false; }
  },
};

// ── Initial seed data ────────────────────────────────────────────────────────
// helper: build alumno record
const al = (id, nombres, apellidos, fechaNac, sexo, apoderado, apoderado2="", telefono="", email="", observaciones="", socioAprendilandia=false) => ({
  id, nombres, apellidos, nombre: (apellidos + " " + nombres).toUpperCase(),
  fechaNac, sexo, apoderado, apoderado2, telefono, email, observaciones, socioAprendilandia,
});

const SEED_ALUMNOS = [
  al("a1",  "JEICOT",       "ACOSTA MARTÍNEZ",     "2018-02-05", "M", "Luz Denia"),
  al("a2",  "LILIANA",      "AGUADO SALAZAR",       "2018-03-11", "F", "Jessica Salazar"),
  al("a3",  "SIMÓN",        "BAHAMONDES LIZANA",    "2017-06-14", "M", "Constansa Lizana"),
  al("a4",  "MIA",          "CARABALLO QUINTERO",   "2017-09-15", "F", "Nislen Quintero"),
  al("a5",  "TOMÁS",        "CARMONA BURGOS",       "2017-04-07", "M", "Maria Jose Burgos"),
  al("a6",  "LUCIANA",      "CORDOVEZ CORTÉZ",      "",           "F", "Lorena Cortez"),
  al("a7",  "AMANDA",       "COVARRUBIAS AYALA",    "2017-06-11", "F", "Belén Rocío Ayala"),
  al("a8",  "MATHIAS",      "DÍAZ VEGAS",           "2017-05-31", "M", "Alixbel Carolina Vegas"),
  al("a9",  "MAITE",        "ECHAVARRIA ARAYA",     "2017-11-09", "F", "Maria Luisa Araya"),
  al("a10", "BASTIÁN",      "FERRADA MARQUEZ",      "",           "M", "Camila Marquez"),
  al("a11", "KORINA",       "GALLARDO RAMOS",       "",           "F", "Candy Ramos Icochea"),
  al("a12", "JEAN PIERRE",  "GASTON SANCHEZ",       "2017-04-05", "M", "Susana Sánchez"),
  al("a13", "DIEGO",        "GONZALEZ GONZALEZ",    "2017-03-15", "M", "Nilianys Gonzalez"),
  al("a14", "ÓPAL",         "GUZMÁN LEAL",          "2017-09-26", "F", "Scarlett Leal"),
  al("a15", "ROBERTO",      "LILLO PARRA",          "2017-06-23", "M", "Carolina Parra Jorquera"),
  al("a16", "FREDY",        "LINO AROS",            "2017-01-14", "M", "Elicet Aros Rosales"),
  al("a17", "VICENTE",      "LOYOLA BUCAREY",       "2017-09-15", "M", "Ana Maria Bucarey"),
  al("a18", "AMPARO",       "MARCHANT MENDOZA",     "",           "F", ""),
  al("a19", "AMANDA",       "MARTÍNEZ FIGUEROA",    "2017-08-24", "F", "Alejandra Figueroa"),
  al("a20", "BENJAMIN",     "MEDINA MOLINA",        "2017-05-29", "M", "Claudia Molina"),
  al("a21", "ASHLEY",       "MELENDEZ ARANGUREN",   "",           "F", "Eukaris"),
  al("a22", "DEREK",        "MINA RIVAS",           "2017-11-14", "M", "Marlin"),
  al("a23", "ARANZA",       "MOLINA BOLAÑO",        "2017-12-14", "F", "Keyla Bolaño"),
  al("a24", "MARÍA",        "MONTANCHEZ RIVAS",     "2017-08-17", "F", "Emy"),
  al("a25", "IGNACIO",      "MORA VIZCAYA",         "2017-10-03", "M", "Estefanía Vizcaya"),
  al("a26", "VICENTE",      "MUÑOZ GUALA",          "2017-06-28", "M", "Andrea"),
  al("a27", "THIAGO",       "MUÑOZ PIMENTEL",       "2017-07-16", "M", "Maryuri Pimentel"),
  al("a28", "MATTEO",       "NOTARI TORRES",        "2017-12-07", "M", "Natalia Notari"),
  al("a29", "FACUNDO",      "OLIVA VALENZUELA",     "2017-11-07", "M", "Paulina"),
  al("a30", "JOSEFA",       "ORELLANA CABEZAS",     "2017-07-03", "F", "Elizabeth Cabezas"),
  al("a31", "SAMANTHA",     "OSORIO DUQUE",         "2017-10-08", "F", "Olisbely Duque"),
  al("a32", "ISABELLA",     "PÉREZ GARRIDO",        "2017-06-19", "F", "Valentina Paola Garrido"),
  al("a33", "GEMMA",        "PESANTEZ RAGA",        "2017-02-20", "F", ""),
  al("a34", "GAHEL",        "PINTO ESPINOZA",       "",           "M", ""),
  al("a35", "AGUSTINA",     "RIVERA CÁRDENAS",      "2017-05-15", "F", "Katherine Cárdenas"),
  al("a36", "TRINIDAD",     "ROJAS SALINAS",        "2018-01-27", "F", "Martina Salinas Urzua"),
  al("a37", "EMILIANO",     "SOTO PERINI",          "2017-12-06", "M", "Giovanna Perini"),
  al("a38", "SAMARA",       "TABARES RAMOS",        "2017-11-27", "F", "Rosa"),
  al("a39", "ISABELLA",     "TERÁN FIERRO",         "2017-08-11", "F", "Giani"),
  al("a40", "BRUNO",        "TRUJILLO ASTUDILLO",   "",           "M", ""),
  al("a41", "MATÍAS",       "VÁSQUEZ RUBILAR",      "",           "M", "Carolina Rubilar"),
  al("a42", "MATTEO",       "VIACAVA BARRENECHEA",  "2017-08-08", "M", "Nicole Barrenechea"),
  al("a43", "MILLAN",       "VICUÑA RODRIGUEZ",     "",           "M", "Yeimily Rodriguez"),
  al("a44", "LAURA",        "VILLEGAS CÁRDENAS",    "2017-11-08", "F", "Evelyn Cárdenas"),
  al("a45", "AMIR",         "ZACARIAS GOMEZ",       "2017-02-28", "M", "Any Gabriella Gómez"),
];

const SEED_TIPOS = [{"id":"69feb9c34b383d80660995ac","nombre":"Salida","color":"#3b82f6"},{"id":"69feb9c34b383d80660995ad","nombre":"Campeonato","color":"#8b5cf6"},{"id":"69feb9c34b383d80660995b0","nombre":"Campaña","color":"#f59e0b"},{"id":"69feb9c34b383d80660995b2","nombre":"Encuesta","color":"#10b981"},{"id":"69feb9e04b97644adcc4bade","nombre":"Actividad CEPA","color":"#ef4444"},{"id":"69feb9c34b383d80660995b3","nombre":"Otro","color":"#6b7280"}];

// ── Subactividad color by rank ───────────────────────────────────────────────
const subColor = (rank) => rank === 0 ? PALETTE.green : rank === 1 ? PALETTE.accent : PALETTE.red;

const SEED_ACTIVIDADES = [{"id":"69ed99ece5542bd797ed84cf","nombre":"Paseo de fin de año","fecha":"2026-12-27","tipos":["69feb9c34b383d80660995ac"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed99bebcf1f1f1037355ed","nombre":"Stand Bingo CEPA","fecha":"2026-11-27","tipos":["69feb9e04b97644adcc4bade"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed98cb5cf2f7a47a648a3b","nombre":"Cicletada","fecha":"2026-10-24","tipos":["69feb9c34b383d80660995ad"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed99d89f79fcb1c80fae5e","nombre":"Rifa Anual","fecha":"2026-10-15","tipos":[],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed98c0444a67a98fc944ed","nombre":"Corrida Familiar","fecha":"2026-10-10","tipos":["69feb9c34b383d80660995ad"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed9bbeaf932c58d58fa7c9","nombre":"Canasta familiar Septiembre","fecha":"2026-09-30","tipos":["69feb9c34b383d80660995b0"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed9c23332519e7ee473e29","nombre":"Once Reunion Julio","fecha":"2026-07-29","tipos":["69feb9c34b383d80660995b3"],"costo":"Gratuita","recurrencia":"Mensual","estado":"No activada","descripcion":""},{"id":"69ed9b9821204e06ef30f573","nombre":"Canasta Solidaria Junio","fecha":"2026-06-30","tipos":["69feb9c34b383d80660995b0"],"costo":"Gratuita","recurrencia":"Mensual","estado":"No activada","descripcion":""},{"id":"69ed9cd1b8972072dce03c0b","nombre":"Pago foto CEPA","fecha":"2026-05-31","tipos":["69feb9e04b97644adcc4bade"],"costo":"Gratuita","recurrencia":"Anual","estado":"Activa","descripcion":""},{"id":"69d065cd05f1350df287494c","nombre":"Copa Kids 2026","fecha":"2026-05-30","tipos":["69feb9c34b383d80660995ad"],"costo":"Gratuita","recurrencia":"Anual","estado":"Activa","descripcion":"Campeonato intercursos de fútbol"},{"id":"69ed99a8384066965cad7cba","nombre":"Stand Copa Kids","fecha":"2026-05-30","tipos":["69feb9c34b383d80660995b0"],"costo":"Gratuita","recurrencia":"Anual","estado":"No activada","descripcion":""},{"id":"69ed98ebe87e9c3d8b8ab4a1","nombre":"Once Reunion Mayo","fecha":"2026-05-27","tipos":["69feb9c34b383d80660995b3"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Suspendida","descripcion":""},{"id":"69fe2a10af255fff752dba55","nombre":"Compra de materiales pequeños","fecha":"2026-05-04","tipos":["69feb9c34b383d80660995b2"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Finalizada","descripcion":"Esta de acuerdo?"},{"id":"69fe29e40c60c3f77fa142e7","nombre":"Despedida de fin de año","fecha":"2026-05-04","tipos":["69feb9c34b383d80660995b2"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Finalizada","descripcion":"Despedida de fin de año 2026"},{"id":"69ed9801e1ce55f1bbe587a9","nombre":"Útiles de aseo","fecha":"2026-04-30","tipos":["69feb9c34b383d80660995b3"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Activa","descripcion":""},{"id":"69ee3812dc2c465bfb6d4a2b","nombre":"Materiales Disco de Netwon","fecha":"2026-04-07","tipos":["69feb9c34b383d80660995b2"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Finalizada","descripcion":"Necesita materiales para realizar Disco de Newton"},{"id":"69ee1e3ad3f822f7ea4e2013","nombre":"Elección huevitos pascua resurrección","fecha":"2026-04-02","tipos":["69feb9c34b383d80660995b2"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Finalizada","descripcion":"Elección de huevitos de chocolate"},{"id":"69ed990ab59d67a65cc6782c","nombre":"Organización onces","fecha":"2026-04-01","tipos":[],"costo":"Gratuita","recurrencia":"Mensual","estado":"No activada","descripcion":""},{"id":"69ed9c81a3f6626d4f0bbbd8","nombre":"Calentar almuerzos marzo","fecha":"2026-03-31","tipos":["69feb9c34b383d80660995b3"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Activa","descripcion":""},{"id":"69ed9b83f7675b28d1330f65","nombre":"Canasta solidaria Marzo","fecha":"2026-03-31","tipos":["69feb9c34b383d80660995b0"],"costo":"Gratuita","recurrencia":"Mensual","estado":"Activa","descripcion":""},{"id":"69ee41a1db5e4dbdb2116a01","nombre":"CEPA 2026","fecha":"2026-03-01","tipos":["69feb9e04b97644adcc4bade"],"costo":"Gratuita","recurrencia":"Anual","estado":"Activa","descripcion":"Socios CEPA 2026"}];

const SEED_ENCUESTAS = [{"id":"69fe2a11f92d97f51365bcec","nombre":"Compra de materiales pequeños","descripcion":"Esta de acuerdo?","estado":"Cerrada","actividadId":"69fe2a10af255fff752dba55","opciones":[{"id":"o1_69fe2a","texto":"Estoy de acuerdo"},{"id":"o2_69fe2a","texto":"No estoy de acuerdo"}],"respuestas":{"a14":"o2_69fe2a","a36":"o2_69fe2a","a19":"o2_69fe2a","a41":"o2_69fe2a","a12":"o2_69fe2a","a30":"o1_69fe2a","a25":"o1_69fe2a","a22":"o1_69fe2a","a24":"o1_69fe2a","a28":"o1_69fe2a","a3":"o1_69fe2a","a33":"o1_69fe2a","a2":"o1_69fe2a","a42":"o1_69fe2a","a43":"o1_69fe2a","a5":"o1_69fe2a","a4":"o1_69fe2a","a8":"o1_69fe2a","a27":"o1_69fe2a","a40":"o1_69fe2a","a37":"o1_69fe2a","a17":"o1_69fe2a","a26":"o1_69fe2a","a45":"o1_69fe2a","a6":"o1_69fe2a","a11":"o1_69fe2a","a7":"o1_69fe2a","a21":"o2_69fe2a","a10":"o1_69fe2a","a23":"o1_69fe2a","a16":"o1_69fe2a","a20":"o1_69fe2a","a13":"o1_69fe2a","a15":"o1_69fe2a"}},{"id":"69fe29e452ab5ac95aa25be6","nombre":"Despedida de fin de año","descripcion":"Despedida de fin de año 2026","estado":"Cerrada","actividadId":"69fe29e40c60c3f77fa142e7","opciones":[{"id":"o1_69fe29","texto":"Parque de entretenciones (Mampato)"},{"id":"o2_69fe29","texto":"Parcela"}],"respuestas":{"a22":"o2_69fe29","a37":"o2_69fe29","a45":"o1_69fe29","a30":"o2_69fe29","a5":"o2_69fe29","a25":"o2_69fe29","a28":"o2_69fe29","a24":"o2_69fe29","a3":"o2_69fe29","a2":"o2_69fe29","a33":"o2_69fe29","a42":"o2_69fe29","a43":"o2_69fe29","a8":"o2_69fe29","a40":"o2_69fe29","a34":"o2_69fe29","a17":"o2_69fe29","a27":"o2_69fe29","a14":"o2_69fe29","a36":"o2_69fe29","a12":"o2_69fe29","a10":"o2_69fe29","a44":"o2_69fe29","a26":"o2_69fe29","a6":"o2_69fe29","a19":"o2_69fe29","a11":"o2_69fe29","a4":"o2_69fe29","a21":"o2_69fe29","a23":"o2_69fe29","a20":"o2_69fe29","a16":"o2_69fe29","a1":"o2_69fe29","a13":"o2_69fe29","a15":"o2_69fe29","a9":"o2_69fe29"}},{"id":"69ee3812aa78c7007e69f645","nombre":"Materiales Disco de Netwon","descripcion":"Necesita materiales para realizar Disco de Newton","estado":"Cerrada","actividadId":"69ee3812dc2c465bfb6d4a2b","opciones":[{"id":"o1_69ee38","texto":"Si, necesito brochetas y lana"},{"id":"o2_69ee38","texto":"No, no necesito materiales"}],"respuestas":{"a37":"o2_69ee38","a19":"o2_69ee38","a41":"o2_69ee38","a36":"o2_69ee38","a13":"o2_69ee38","a33":"o2_69ee38","a32":"o2_69ee38","a39":"o2_69ee38","a26":"o2_69ee38","a3":"o2_69ee38","a5":"o2_69ee38","a14":"o2_69ee38","a44":"o2_69ee38","a45":"o1_69ee38","a9":"o1_69ee38","a24":"o1_69ee38","a7":"o1_69ee38","a27":"o1_69ee38","a28":"o1_69ee38","a8":"o1_69ee38","a30":"o1_69ee38","a22":"o1_69ee38","a34":"o1_69ee38","a16":"o1_69ee38","a20":"o1_69ee38","a23":"o1_69ee38","a42":"o1_69ee38","a1":"o1_69ee38","a11":"o1_69ee38","a38":"o1_69ee38","a29":"o1_69ee38","a4":"o1_69ee38","a6":"o1_69ee38","a25":"o1_69ee38","a2":"o1_69ee38","a15":"o1_69ee38"}},{"id":"69ee1e3bf3a559d84b848ae0","nombre":"Elección huevitos pascua resurrección","descripcion":"Elección de huevitos de chocolate","estado":"Cerrada","actividadId":"69ee1e3ad3f822f7ea4e2013","opciones":[{"id":"o1_69ee1e","texto":"Loly Choc $55.000 aprox"},{"id":"o2_69ee1e","texto":"Ambrosoli $85.000 aprox"}],"respuestas":{"a11":"o2_69ee1e","a6":"o2_69ee1e","a40":"o2_69ee1e","a20":"o2_69ee1e","a21":"o2_69ee1e","a19":"o2_69ee1e","a7":"o2_69ee1e","a17":"o2_69ee1e","a18":"o1_69ee1e","a23":"o1_69ee1e","a33":"o1_69ee1e","a2":"o1_69ee1e","a42":"o1_69ee1e","a38":"o1_69ee1e","a9":"o1_69ee1e","a30":"o1_69ee1e","a37":"o1_69ee1e","a45":"o1_69ee1e","a12":"o1_69ee1e","a10":"o1_69ee1e","a39":"o1_69ee1e","a13":"o1_69ee1e","a5":"o1_69ee1e","a24":"o1_69ee1e","a43":"o1_69ee1e","a36":"o2_69ee1e","a41":"o2_69ee1e","a3":"o2_69ee1e","a28":"o2_69ee1e","a44":"o2_69ee1e","a8":"o2_69ee1e","a14":"o2_69ee1e","a34":"o2_69ee1e","a16":"o2_69ee1e","a31":"o2_69ee1e","a25":"o2_69ee1e","a15":"o2_69ee1e","a4":"o2_69ee1e","a27":"o2_69ee1e"}}];

const SEED_PARTICIPACION = {"69ed9cd1b8972072dce03c0b":{"a17":true,"a36":true,"a5":true,"a27":true,"a3":true,"a38":true,"a15":true,"a28":true,"a41":true,"a8":true,"a42":true,"a4":true,"a44":true,"a24":true,"a9":true,"a2":true,"a43":true,"a11":true,"a30":true,"a1":true,"a12":true,"a25":true,"a29":true,"a34":true,"a33":true,"a39":true,"a16":true,"a37":true,"a22":true,"a40":true,"a20":true,"a10":true,"a23":true,"a18":true,"a45":true,"a35":true,"a19":true,"a7":true},"69d065cd05f1350df287494c":{"a18":true,"a7":true,"a19":true,"a16":true,"a42":true,"a29":true,"a27":true,"a9":true,"a37":true,"a39":true,"a24":true,"a20":true,"a11":true,"a45":true,"a8":true,"a2":true,"a30":true,"a43":true,"a17":true,"a15":true},"69fe2a10af255fff752dba55":{"a14":true,"a36":true,"a19":true,"a41":true,"a12":true,"a30":true,"a25":true,"a22":true,"a24":true,"a28":true,"a3":true,"a33":true,"a2":true,"a42":true,"a43":true,"a5":true,"a4":true,"a8":true,"a27":true,"a40":true,"a37":true,"a17":true,"a26":true,"a45":true,"a6":true,"a11":true,"a7":true,"a21":true,"a10":true,"a23":true,"a16":true,"a20":true,"a13":true,"a15":true},"69fe29e40c60c3f77fa142e7":{"a22":true,"a37":true,"a45":true,"a30":true,"a5":true,"a25":true,"a28":true,"a24":true,"a3":true,"a2":true,"a33":true,"a42":true,"a43":true,"a8":true,"a40":true,"a34":true,"a17":true,"a27":true,"a14":true,"a36":true,"a12":true,"a10":true,"a44":true,"a26":true,"a6":true,"a19":true,"a11":true,"a4":true,"a21":true,"a23":true,"a20":true,"a16":true,"a1":true,"a13":true,"a15":true,"a9":true},"69ee41a1db5e4dbdb2116a01":{"a7":true,"a44":true,"a38":true,"a5":true,"a8":true,"a4":true,"a25":true,"a18":true,"a34":true,"a27":true,"a40":true,"a22":true,"a42":true,"a29":true,"a3":true,"a9":true,"a39":true,"a20":true,"a11":true,"a45":true,"a24":true,"a37":true,"a16":true,"a12":true,"a41":true,"a1":true,"a30":true,"a2":true,"a43":true,"a10":true,"a17":true,"a15":true},"69ee3812dc2c465bfb6d4a2b":{"a37":true,"a19":true,"a41":true,"a36":true,"a13":true,"a33":true,"a32":true,"a39":true,"a26":true,"a3":true,"a5":true,"a14":true,"a44":true,"a45":true,"a9":true,"a24":true,"a7":true,"a27":true,"a28":true,"a8":true,"a30":true,"a22":true,"a34":true,"a16":true,"a20":true,"a23":true,"a42":true,"a1":true,"a11":true,"a38":true,"a29":true,"a4":true,"a6":true,"a25":true,"a2":true,"a15":true},"69ee1e3ad3f822f7ea4e2013":{"a11":true,"a6":true,"a18":true,"a23":true,"a33":true,"a2":true,"a42":true,"a38":true,"a9":true,"a30":true,"a37":true,"a45":true,"a12":true,"a10":true,"a39":true,"a13":true,"a5":true,"a24":true,"a43":true,"a36":true,"a41":true,"a19":true,"a3":true,"a17":true,"a7":true,"a28":true,"a44":true,"a8":true,"a20":true,"a14":true,"a40":true,"a34":true,"a21":true,"a16":true,"a31":true,"a25":true,"a15":true,"a4":true,"a27":true},"69ee0d86cb68e0ac8889f958":{"a31":true,"a15":true,"a14":true,"a16":true,"a37":true,"a40":true,"a20":true,"a10":true,"a23":true,"a18":true,"a45":true,"a7":true,"a35":true},"69ee0bf833a94a04e25e478a":{"a36":true,"a27":true,"a3":true,"a38":true,"a41":true,"a4":true,"a42":true,"a14":true,"a15":true,"a2":true,"a6":true,"a24":true,"a8":true,"a30":true,"a1":true,"a34":true,"a25":true,"a33":true,"a16":true,"a37":true,"a13":true,"a20":true,"a40":true,"a21":true,"a35":true},"69ed9c81a3f6626d4f0bbbd8":{"a12":true,"a43":true,"a31":true},"69ed990ab59d67a65cc6782c":{"a43":true,"a17":true,"a10":true,"a15":true,"a30":true,"a2":true}};
// Tema claro formal (antes oscuro: bg #0f172a, card #1e293b, border #334155, text #f1f5f9)
const PALETTE = {
  bg: "#f4f6f9", card: "#ffffff", border: "#dde3ea",
  text: "#1e293b", muted: "#64748b", accent: "#1f4e79",
  green: "#15803d", red: "#b91c1c", orange: "#b45309", purple: "#6d28d9",
};

const pct = (n, d) => d === 0 ? 0 : Math.round((n / d) * 100);
const pctColor = (p) => p === 100 ? PALETTE.green : p >= 50 ? PALETTE.orange : p > 0 ? "#f97316" : PALETTE.muted;

// ── Icons ─────────────────────────────────────────────────────────────────────
const Icon = ({ name, size = 18, color = "currentColor" }) => {
  const paths = {
    graduacion: <><path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></>,
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>,
    activity: <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    check: <><polyline points="20 6 9 17 4 12"/></>,
    x: <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    plus: <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    edit: <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    trash: <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></>,
    eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
    tag: <><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></>,
    survey: <><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></>,
    stats: <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>,
    folder: <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
    menu: <><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    search: <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    chevron: <><polyline points="6 9 12 15 18 9"/></>,
    close: <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    participation: <><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
};

// ── UI Components ─────────────────────────────────────────────────────────────
const Modal = ({ title, onClose, children, wide }) => (
  <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
    <div style={{ background: PALETTE.card, borderRadius: 16, border: `1px solid ${PALETTE.border}`, width: "100%", maxWidth: wide ? 700 : 480, maxHeight: "90vh", overflow: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: `1px solid ${PALETTE.border}` }}>
        <h2 style={{ margin: 0, color: PALETTE.text, fontSize: 18, fontWeight: 700 }}>{title}</h2>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted, padding: 4 }}><Icon name="close" size={20} /></button>
      </div>
      <div style={{ padding: 24 }}>{children}</div>
    </div>
  </div>
);

const Field = ({ label, children }) => (
  <div style={{ marginBottom: 16 }}>
    <label style={{ display: "block", color: PALETTE.muted, fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>{label}</label>
    {children}
  </div>
);

const Input = (props) => (
  <input {...props} style={{ width: "100%", background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 8, padding: "10px 12px", color: PALETTE.text, fontSize: 14, outline: "none", boxSizing: "border-box", ...props.style }} />
);

const Select = ({ children, ...props }) => (
  <select {...props} style={{ width: "100%", background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 8, padding: "10px 12px", color: PALETTE.text, fontSize: 14, outline: "none", boxSizing: "border-box" }}>
    {children}
  </select>
);

const Btn = ({ children, onClick, variant = "primary", small, style: s }) => {
  const bg = variant === "primary" ? PALETTE.accent : "transparent";
  const border = variant === "ghost" ? `1px solid ${PALETTE.border}` : "none";
  return (
    <button onClick={onClick} style={{ background: bg, border, borderRadius: 8, color: variant === "primary" ? "white" : PALETTE.text, padding: small ? "6px 12px" : "10px 20px", fontSize: small ? 12 : 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, ...s }}>
      {children}
    </button>
  );
};

const Badge = ({ text, color }) => (
  <span style={{ background: color + "22", color, border: `1px solid ${color}44`, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{text}</span>
);

// ── Dashboard ─────────────────────────────────────────────────────────────────
const Dashboard = ({ alumnos, actividades, encuestas, participacion, tipos, onNavigate }) => {
  const actsContablesIds = new Set(actividades.filter(a => ["Activa","Finalizada"].includes(a.estado)).map(a => a.id));
  const totalPart = Object.entries(participacion).reduce((s, [actId, alums]) => actsContablesIds.has(actId) ? s + Object.values(alums).filter(Boolean).length : s, 0);
  const recentAct = [...actividades].filter(a => ["Activa","Finalizada"].includes(a.estado)).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 4);
  return (
    <div>
      <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, marginBottom: 24 }}>Dashboard</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16, marginBottom: 28 }}>
        {[
          { label: "Alumnos", value: alumnos.length, icon: "users", color: PALETTE.accent, page: "alumnos" },
          { label: "Actividades", value: actividades.length, icon: "activity", color: PALETTE.purple, page: "actividades" },
          { label: "Encuestas", value: encuestas.length, icon: "survey", color: PALETTE.green, page: "encuestas" },
          { label: "Participaciones", value: totalPart, icon: "participation", color: PALETTE.orange, page: "participacion" },
        ].map(c => (
          <div key={c.label} onClick={() => c.page && onNavigate(c.page)}
            style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 20, cursor: c.page ? "pointer" : "default" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <div style={{ background: c.color + "22", borderRadius: 8, padding: 8 }}><Icon name={c.icon} size={18} color={c.color} /></div>
              <span style={{ color: PALETTE.muted, fontSize: 12 }}>{c.label}{c.page ? " →" : ""}</span>
            </div>
            <div style={{ color: PALETTE.text, fontSize: 28, fontWeight: 800 }}>{c.value}</div>
          </div>
        ))}
      </div>
      <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 20 }}>
        <h3 style={{ color: PALETTE.text, margin: "0 0 16px", fontSize: 15, fontWeight: 700 }}>Actividades recientes</h3>
        {recentAct.map(act => {
          const tiposAct = tipos.filter(t => act.tipos.includes(t.id));
          return (
            <div key={act.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: `1px solid ${PALETTE.border}` }}>
              <div>
                <div style={{ color: PALETTE.text, fontSize: 14, fontWeight: 600 }}>{act.nombre}</div>
                <div style={{ color: PALETTE.muted, fontSize: 12, marginTop: 2 }}>{act.fecha}</div>
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {tiposAct.map(t => <Badge key={t.id} text={t.nombre} color={t.color} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── Alumnos ───────────────────────────────────────────────────────────────────
// Alumno del curso u "otro curso / hermano": tipo, curso de origen, vínculo y copiar apoderados de otro alumno
const nombreCompletoAl = a => [a.nombres, a.nombre2, a.apellidos, a.apellido2].filter(Boolean).join(" ") || a.nombre || "";
const etiquetaExterno = a => "Otro curso" + (a.cursoExterno ? " · " + a.cursoExterno : "");
const BloqueExterno = ({ form, setForm, alumnos, excluirId }) => {
  const candidatos = [...alumnos].filter(a => a.id !== excluirId && (a.apod1_nombre || a.apoderado))
    .sort((a, b) => (a.apellidos || a.nombre || "").localeCompare(b.apellidos || b.nombre || "", "es"));
  const copiar = (id) => {
    const o = alumnos.find(x => x.id === id); if (!o) return;
    setForm(f => ({ ...f,
      apod1_nombre: o.apod1_nombre || o.apoderado || "", apod1_rut: o.apod1_rut || "", apod1_cel: o.apod1_cel || o.telefono || "",
      apod1_email: o.apod1_email || o.email || "", apod1_fnac: o.apod1_fnac || "", apod1_sexo: o.apod1_sexo || "",
      apod2_nombre: o.apod2_nombre || o.apoderado2 || "", apod2_rut: o.apod2_rut || "", apod2_cel: o.apod2_cel || "",
      apod2_email: o.apod2_email || "", apod2_fnac: o.apod2_fnac || "", apod2_sexo: o.apod2_sexo || "",
      vinculo: f.vinculo || `Hermano/a de ${nombreCompletoAl(o)}` }));
  };
  return (
    <div style={{ background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 10, padding: 12, marginBottom: 14 }}>
      <Field label="Tipo de alumno">
        <Select value={form.externo ? "externo" : "curso"} onChange={e => setForm(f => ({ ...f, externo: e.target.value === "externo" }))}>
          <option value="curso">Del curso (3° C)</option>
          <option value="externo">De otro curso o hermano/a (fuera del curso)</option>
        </Select>
      </Field>
      {form.externo && (
        <>
          <div style={{ color: PALETTE.muted, fontSize: 12, margin: "-2px 0 10px", lineHeight: 1.4 }}>
            Puede usar Aprendo y Aprendilandia, pero no cuenta en encuestas, participación ni estadísticas del curso.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Field label="Curso de origen"><Input value={form.cursoExterno || ""} onChange={e => setForm(f => ({ ...f, cursoExterno: e.target.value }))} placeholder="Ej.: 5° B" /></Field>
            <Field label="Vínculo (opcional)"><Input value={form.vinculo || ""} onChange={e => setForm(f => ({ ...f, vinculo: e.target.value }))} placeholder="Ej.: Hermana de ..." /></Field>
          </div>
          <Field label="Copiar apoderados de otro alumno (si comparten apoderado)">
            <Select value="" onChange={e => copiar(e.target.value)}>
              <option value="">— No copiar —</option>
              {candidatos.map(a => <option key={a.id} value={a.id}>{idVisible(a.id)} · {nombreCompletoAl(a)}{a.externo ? " (otro curso)" : ""}</option>)}
            </Select>
          </Field>
        </>
      )}
    </div>
  );
};

const Alumnos = ({ alumnos, setAlumnos, actividades, participacion, tipos, isAdmin, creditosManuales }) => {
  const [search, setSearch] = useState("");
  const [filterTipo, setFilterTipo] = useState("");
  const [sortMode, setSortMode] = useState("apellido");
  const [modalOpen, setModalOpen] = useState(false);
  const [viewAlumno, setViewAlumno] = useState(null);
  const [editAlumno, setEditAlumno] = useState(null);
  const [form, setForm] = useState({ nombre: "", fechaNac: "", sexo: "M", apoderado: "" });
  const [grupo, setGrupo] = useState("curso");   // curso | externos | todos
  const nCurso = alumnos.filter(a => !a.externo).length, nExt = alumnos.filter(a => a.externo).length;

  const filtered = alumnos
    .filter(a => {
      if (grupo === "curso" && a.externo) return false;
      if (grupo === "externos" && !a.externo) return false;
      if (!a.nombre.toLowerCase().includes(search.toLowerCase())) return false;
      if (!filterTipo) return true;
      const actsOfType = actividades.filter(act => act.tipos.includes(filterTipo));
      return actsOfType.some(act => participacion[act.id]?.[a.id]);
    })
    .sort((a, b) => {
      if (sortMode === "nombre") {
        const na = (a.nombres || a.nombre || "").split(" ")[0];
        const nb = (b.nombres || b.nombre || "").split(" ")[0];
        return na.localeCompare(nb, "es");
      }
      // por apellido
      const aa = a.apellidos || a.nombre || "";
      const ab = b.apellidos || b.nombre || "";
      return aa.localeCompare(ab, "es");
    });

  const actsForTipo = (tipoId) => actividades.filter(a => a.tipos.includes(tipoId) && ["Activa","Finalizada"].includes(a.estado));
  const tiposConActividades = tipos.filter(t => actsForTipo(t.id).length > 0);
  const emptyForm = { nombres: "", apellidos: "", fechaNac: "", sexo: "M", apoderado: "", apoderado2: "", telefono: "", email: "", observaciones: "", socioAprendilandia: false, externo: false, cursoExterno: "", vinculo: "" };
  const openNew = () => { setForm({ ...emptyForm, externo: grupo === "externos" }); setEditAlumno(null); setModalOpen(true); };
  const openEdit = (al) => {
    let nombres = al.nombres || "";
    let apellidos = al.apellidos || "";
    if (!nombres && al.nombre) {
      const parts = al.nombre.trim().split(" ");
      nombres = parts.slice(-1)[0];
      apellidos = parts.slice(0, -1).join(" ");
    }
    setForm({
      nombres, apellidos,
      nombre2: al.nombre2 || "", apellido2: al.apellido2 || "",
      rut: al.rut || "", fechaNac: al.fechaNac || "", sexo: al.sexo || "M",
      apoderado: al.apoderado || "", apoderado2: al.apoderado2 || "",
      telefono: al.telefono || "", email: al.email || "",
      observaciones: al.observaciones || "", socioAprendilandia: al.socioAprendilandia || false,
      externo: !!al.externo, cursoExterno: al.cursoExterno || "", vinculo: al.vinculo || "",
      apod1_nombre: al.apod1_nombre || al.apoderado || "",
      apod1_rut: al.apod1_rut || "",
      apod1_cel: al.apod1_cel || al.telefono || "",
      apod1_email: al.apod1_email || al.email || "",
      apod1_fnac: al.apod1_fnac || "", apod1_sexo: al.apod1_sexo || "",
      apod2_nombre: al.apod2_nombre || al.apoderado2 || "",
      apod2_rut: al.apod2_rut || "",
      apod2_cel: al.apod2_cel || "",
      apod2_email: al.apod2_email || "",
      apod2_fnac: al.apod2_fnac || "", apod2_sexo: al.apod2_sexo || "",
    });
    setEditAlumno(al); setModalOpen(true);
  };
  const save = () => {
    if (!form.nombres.trim() || !form.apellidos.trim()) return;
    const nombreCompleto = [form.apellidos, form.apellido2, form.nombres, form.nombre2].filter(Boolean).map(s=>s.trim().toUpperCase()).join(" ");
    const data = { ...form,
      nombre: nombreCompleto,
      nombres: form.nombres.trim().toUpperCase(),
      nombre2: (form.nombre2||"").trim().toUpperCase(),
      apellidos: form.apellidos.trim().toUpperCase(),
      apellido2: (form.apellido2||"").trim().toUpperCase(),
      apoderado: form.apod1_nombre || form.apoderado,
      apoderado2: form.apod2_nombre || form.apoderado2,
      telefono: form.apod1_cel || form.telefono,
      email: form.apod1_email || form.email,
    };
    if (editAlumno) setAlumnos(prev => prev.map(a => a.id === editAlumno.id ? { ...a, ...data } : a));
    else setAlumnos(prev => {
      // Alumnos de otro curso: E01, E02... · del curso: id único por fecha
      const nums = prev.map(a => /^e(\d+)$/i.exec(String(a.id))).filter(Boolean).map(m => Number(m[1]));
      const id = data.externo ? "e" + ((nums.length ? Math.max(...nums) : 0) + 1) : "a" + Date.now();
      return [...prev, { ...data, id }];
    });
    setModalOpen(false);
  };
  const del = (id) => { if (window.confirm("¿Eliminar alumno?")) { setAlumnos(prev => prev.filter(a => a.id !== id)); DB.deleteRow('alumnos', { id }); } };

  return (
    <div>
      <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Alumnos</h1>
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 180, position: "relative" }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: PALETTE.muted }}><Icon name="search" size={15} /></span>
          <Input placeholder="Buscar alumno..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 34 }} />
        </div>
        <Select value={filterTipo} onChange={e => setFilterTipo(e.target.value)} style={{ flex: "0 0 160px" }}>
          <option value="">Todos los tipos</option>
          {tipos.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </Select>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <Btn variant={grupo === "curso" ? "primary" : "ghost"} small onClick={() => setGrupo("curso")}>Del curso ({nCurso})</Btn>
        <Btn variant={grupo === "externos" ? "primary" : "ghost"} small onClick={() => setGrupo("externos")}>Otros cursos / hermanos ({nExt})</Btn>
        <Btn variant={grupo === "todos" ? "primary" : "ghost"} small onClick={() => setGrupo("todos")}>Todos ({alumnos.length})</Btn>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {isAdmin && <Btn onClick={openNew}><Icon name="plus" size={15} />Nuevo Alumno</Btn>}
        <Btn variant={sortMode === "apellido" ? "primary" : "ghost"} small onClick={() => setSortMode("apellido")}>Por apellido</Btn>
        <Btn variant={sortMode === "nombre" ? "primary" : "ghost"} small onClick={() => setSortMode("nombre")}>Por nombre</Btn>
      </div>
      <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                <th style={{ textAlign: "left", padding: "12px 16px", color: PALETTE.muted, fontSize: 12, fontWeight: 700 }}>Nombre</th>
                {tiposConActividades.map(t => <th key={t.id} style={{ textAlign: "center", padding: "12px 10px", color: t.color, fontSize: 11, fontWeight: 700 }}>{t.nombre}</th>)}
                <th style={{ textAlign: "center", padding: "12px 10px", color: PALETTE.accent, fontSize: 11, fontWeight: 700 }}>Créditos</th>
                <th style={{ textAlign: "center", padding: "12px 10px", color: PALETTE.muted, fontSize: 12 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(al => (
                <tr key={al.id} style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                  <td style={{ padding: "14px 16px", fontSize: 13, fontWeight: 600 }}>
                    <span onClick={() => setViewAlumno(al)} style={{ color: PALETTE.accent, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>
                      {al.nombres && al.apellidos ? al.nombres + " " + al.apellidos : al.nombre}
                    </span>
                    {al.externo && <span style={{ marginLeft: 8 }}><Badge text={etiquetaExterno(al)} color={PALETTE.orange} /></span>}
                  </td>
                  {tiposConActividades.map(t => {
                    const acts = actsForTipo(t.id);
                    const done = acts.filter(a => participacion[a.id]?.[al.id]).length;
                    const total = acts.length;
                    const p = pct(done, total);
                    if (al.externo) return <td key={t.id} style={{ textAlign: "center", padding: "14px 10px", color: PALETTE.muted }}>—</td>;
                    return (
                      <td key={t.id} style={{ textAlign: "center", padding: "14px 10px" }}>
                        <span style={{ color: pctColor(p), fontWeight: 700, fontSize: 13 }}>{done}/{total}</span>
                        <span style={{ color: pctColor(p), fontSize: 11, marginLeft: 4 }}>({p}%)</span>
                      </td>
                    );
                  })}
                  <td style={{ textAlign: "center", padding: "14px 10px" }}>
                    {al.externo ? <span style={{ color: PALETTE.muted }}>—</span> : <span style={{ color: PALETTE.accent, fontWeight: 800, fontSize: 14 }}>
                      ${calcCreditos(al.id, actividades, participacion, creditosManuales).total.toLocaleString("es-CL")}
                    </span>}
                  </td>
                  <td style={{ textAlign: "center", padding: "14px 10px" }}>
                    <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                      <button onClick={() => setViewAlumno(al)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="eye" size={16} /></button>
                      {isAdmin && <button onClick={() => openEdit(al)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="edit" size={16} /></button>}
                      {isAdmin && <button onClick={() => del(al.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={16} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {viewAlumno && (() => {
        const actsContables = actividades.filter(a => ["Activa", "Finalizada"].includes(a.estado));
        const totalActs = actsContables.length;
        const partCount = actsContables.filter(act => participacion[act.id]?.[viewAlumno.id]).length;
        // Group activities by tipo
        const actsByTipo = viewAlumno.externo ? [] : tipos.map(t => ({
          ...t,
          acts: actividades.filter(act => act.tipos.includes(t.id))
        })).filter(t => t.acts.length > 0);
        // Activities with no tipo
        const sinTipo = viewAlumno.externo ? [] : actividades.filter(act => act.tipos.length === 0);

        return (
        <Modal title="Ficha del Alumno" onClose={() => setViewAlumno(null)} wide>
          {/* Nombre */}
          <div style={{ marginBottom: 4 }}>
            <div style={{ color: PALETTE.text, fontWeight: 800, fontSize: 20 }}>
              {viewAlumno.apellidos && viewAlumno.nombres
                ? viewAlumno.apellidos + " " + viewAlumno.nombres
                : viewAlumno.nombre}
            </div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <Badge text={viewAlumno.sexo === "M" ? "Masculino" : "Femenino"} color={viewAlumno.sexo === "M" ? PALETTE.accent : PALETTE.purple} />
            {viewAlumno.socioAprendilandia && <span style={{ marginLeft: 8 }}><Badge text="Socio Aprendilandia" color={PALETTE.green} /></span>}
            {viewAlumno.externo && <span style={{ marginLeft: 8 }}><Badge text={etiquetaExterno(viewAlumno)} color={PALETTE.orange} /></span>}
          </div>

          {/* Info grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 24px", marginBottom: 20, fontSize: 13 }}>
            <div><span style={{ color: PALETTE.muted }}>Nacimiento: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.fechaNac || "—"}</span></div>
            <div><span style={{ color: PALETTE.muted }}>Curso: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.externo ? (viewAlumno.cursoExterno || "Otro curso") : "3ro C"}</span></div>
            {viewAlumno.externo && viewAlumno.vinculo && <div style={{ gridColumn: "1/-1" }}><span style={{ color: PALETTE.muted }}>Vínculo: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.vinculo}</span></div>}
            <div><span style={{ color: PALETTE.muted }}>Apoderado: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.apoderado || "—"}</span></div>
            <div><span style={{ color: PALETTE.muted }}>Teléfono: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.telefono || "—"}</span></div>
            {viewAlumno.apoderado2 && <div style={{ gridColumn: "1/-1" }}><span style={{ color: PALETTE.muted }}>Apoderado suplente: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.apoderado2}</span></div>}
            {viewAlumno.email && <div style={{ gridColumn: "1/-1" }}><span style={{ color: PALETTE.muted }}>Email: </span><span style={{ color: PALETTE.text, fontWeight: 600 }}>{viewAlumno.email}</span></div>}
            {viewAlumno.observaciones && <div style={{ gridColumn: "1/-1" }}><span style={{ color: PALETTE.muted }}>Obs: </span><span style={{ color: PALETTE.text }}>{viewAlumno.observaciones}</span></div>}
          </div>

          {/* Stats bar */}
          {viewAlumno.externo && <div style={{ background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 10, padding: "10px 14px", marginBottom: 20, color: PALETTE.muted, fontSize: 12 }}>Alumno de otro curso: no participa en las actividades ni encuestas del curso. Su uso de Aprendo se ve en el Reporte.</div>}
          <div style={{ display: viewAlumno.externo ? "none" : "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 24 }}>
            {[
              { label: "Participación", value: `${partCount}/${totalActs}`, color: PALETTE.accent },
              { label: "% Asistencia", value: totalActs > 0 ? Math.round(partCount/totalActs*100) + "%" : "0%", color: PALETTE.green },
              { label: "Encuestas resp.", value: Object.values(viewAlumno.id ? {} : {}).length + "—", color: PALETTE.purple },
            ].map(s => (
              <div key={s.label} style={{ background: PALETTE.bg, borderRadius: 12, padding: "14px 12px", textAlign: "center", border: `1px solid ${PALETTE.border}` }}>
                <div style={{ color: s.color, fontWeight: 800, fontSize: 22 }}>{s.value}</div>
                <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Activities by tipo */}
          {!viewAlumno.externo && <div style={{ color: PALETTE.text, fontWeight: 700, fontSize: 15, marginBottom: 16 }}>Actividades</div>}
          {actsByTipo.map(t => (
            <div key={t.id} style={{ marginBottom: 20 }}>
              <div style={{ color: t.color, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>
                {t.nombre} ({t.acts.length})
              </div>
              {t.acts.map(act => {
                const partio = participacion[act.id]?.[viewAlumno.id];
                return (
                  <div key={act.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 8, marginBottom: 4, background: partio ? PALETTE.green + "11" : PALETTE.red + "0a" }}>
                    <div style={{ width: 22, height: 22, borderRadius: "50%", background: partio ? PALETTE.green + "33" : PALETTE.red + "22", border: `2px solid ${partio ? PALETTE.green : PALETTE.red}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon name={partio ? "check" : "x"} size={11} color={partio ? PALETTE.green : PALETTE.red} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <span style={{ color: PALETTE.text, fontSize: 13 }}>{act.nombre}</span>
                    </div>
                    <span style={{ color: PALETTE.muted, fontSize: 11 }}>{act.fecha}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {sinTipo.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ color: PALETTE.muted, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>Sin tipo ({sinTipo.length})</div>
              {sinTipo.map(act => {
                const partio = participacion[act.id]?.[viewAlumno.id];
                return (
                  <div key={act.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 8, marginBottom: 4, background: partio ? PALETTE.green + "11" : PALETTE.red + "0a" }}>
                    <div style={{ width: 22, height: 22, borderRadius: "50%", background: partio ? PALETTE.green + "33" : PALETTE.red + "22", border: `2px solid ${partio ? PALETTE.green : PALETTE.red}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon name={partio ? "check" : "x"} size={11} color={partio ? PALETTE.green : PALETTE.red} />
                    </div>
                    <span style={{ color: PALETTE.text, fontSize: 13, flex: 1 }}>{act.nombre}</span>
                    <span style={{ color: PALETTE.muted, fontSize: 11 }}>{act.fecha}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Modal>
        );
      })()}
      {modalOpen && (
        <Modal title={editAlumno ? "Editar Alumno" : "Nuevo Alumno"} onClose={() => setModalOpen(false)} wide>
          <BloqueExterno form={form} setForm={setForm} alumnos={alumnos} excluirId={editAlumno?.id} />
          {/* Datos del alumno */}
          <div style={{ color: PALETTE.accent, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>Datos del alumno</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Primer nombre *"><Input value={form.nombres} onChange={e => setForm(f => ({ ...f, nombres: e.target.value.toUpperCase() }))} placeholder="JEAN PIERRE" /></Field>
            <Field label="Segundo nombre"><Input value={form.nombre2||""} onChange={e => setForm(f => ({ ...f, nombre2: e.target.value.toUpperCase() }))} placeholder="Opcional" /></Field>
            <Field label="Apellido paterno *"><Input value={form.apellidos} onChange={e => setForm(f => ({ ...f, apellidos: e.target.value.toUpperCase() }))} placeholder="GARCÍA" /></Field>
            <Field label="Apellido materno"><Input value={form.apellido2||""} onChange={e => setForm(f => ({ ...f, apellido2: e.target.value.toUpperCase() }))} placeholder="LÓPEZ" /></Field>
            <Field label="RUT"><Input value={form.rut||""} onChange={e => setForm(f => ({ ...f, rut: e.target.value }))} placeholder="12345678-9" /></Field>
            <Field label="Fecha de nacimiento"><Input type="date" value={form.fechaNac} onChange={e => setForm(f => ({ ...f, fechaNac: e.target.value }))} /></Field>
            <Field label="Sexo">
              <Select value={form.sexo} onChange={e => setForm(f => ({ ...f, sexo: e.target.value }))}>
                <option value="M">Masculino</option><option value="F">Femenino</option>
              </Select>
            </Field>
          </div>
          {/* Apoderado 1 */}
          <div style={{ color: PALETTE.accent, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, margin: "14px 0 8px" }}>Apoderado titular</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Nombre completo"><Input value={form.apod1_nombre||""} onChange={e => setForm(f => ({ ...f, apod1_nombre: e.target.value.toUpperCase() }))} placeholder="Nombre del apoderado" /></Field>
            <Field label="RUT"><Input value={form.apod1_rut||""} onChange={e => setForm(f => ({ ...f, apod1_rut: e.target.value }))} placeholder="12345678-9" /></Field>
            <Field label="Teléfono"><Input value={form.apod1_cel||""} onChange={e => setForm(f => ({ ...f, apod1_cel: e.target.value }))} placeholder="+56 9 1234 5678" /></Field>
            <Field label="Email"><Input type="email" value={form.apod1_email||""} onChange={e => setForm(f => ({ ...f, apod1_email: e.target.value }))} placeholder="correo@email.com" /></Field>
            <Field label="Fecha de nacimiento"><DateInput value={form.apod1_fnac||""} onChange={v => setForm(f => ({ ...f, apod1_fnac: v }))} /></Field>
            <Field label="Sexo"><Select value={form.apod1_sexo||""} onChange={e => setForm(f => ({ ...f, apod1_sexo: e.target.value }))}><option value="">— sin indicar —</option><option value="M">Masculino</option><option value="F">Femenino</option></Select></Field>
          </div>
          {/* Apoderado 2 */}
          <div style={{ color: PALETTE.accent, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, margin: "14px 0 8px" }}>Apoderado suplente (opcional)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Nombre completo"><Input value={form.apod2_nombre||""} onChange={e => setForm(f => ({ ...f, apod2_nombre: e.target.value.toUpperCase() }))} placeholder="Opcional" /></Field>
            <Field label="RUT"><Input value={form.apod2_rut||""} onChange={e => setForm(f => ({ ...f, apod2_rut: e.target.value }))} placeholder="12345678-9" />{rutRepetido(form.apod1_rut, form.apod2_rut) && <div style={{ color: "#ef4444", fontSize: 11, marginTop: 4 }}>⚠ Es el mismo RUT del apoderado titular. Corrígelo o déjalo vacío.</div>}</Field>
            <Field label="Teléfono"><Input value={form.apod2_cel||""} onChange={e => setForm(f => ({ ...f, apod2_cel: e.target.value }))} placeholder="+56 9 1234 5678" /></Field>
            <Field label="Email"><Input type="email" value={form.apod2_email||""} onChange={e => setForm(f => ({ ...f, apod2_email: e.target.value }))} placeholder="correo@email.com" /></Field>
            <Field label="Fecha de nacimiento"><DateInput value={form.apod2_fnac||""} onChange={v => setForm(f => ({ ...f, apod2_fnac: v }))} /></Field>
            <Field label="Sexo"><Select value={form.apod2_sexo||""} onChange={e => setForm(f => ({ ...f, apod2_sexo: e.target.value }))}><option value="">— sin indicar —</option><option value="M">Masculino</option><option value="F">Femenino</option></Select></Field>
          </div>
          {/* Socio y observaciones */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "14px 0 8px" }}>
            <button onClick={() => setForm(f => ({ ...f, socioAprendilandia: !f.socioAprendilandia }))} style={{ width: 44, height: 24, borderRadius: 12, background: form.socioAprendilandia ? PALETTE.accent : PALETTE.border, border: "none", cursor: "pointer", position: "relative", flexShrink: 0 }}>
              <span style={{ position: "absolute", top: 3, left: form.socioAprendilandia ? 23 : 3, width: 18, height: 18, borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
            </button>
            <span style={{ color: PALETTE.text, fontSize: 14 }}>Socio Aprendilandia</span>
          </div>
          <Field label="Observaciones">
            <textarea value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))}
              placeholder="Notas adicionales..."
              style={{ width: "100%", background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 8, padding: "10px 12px", color: PALETTE.text, fontSize: 14, outline: "none", boxSizing: "border-box", minHeight: 60, resize: "vertical", fontFamily: "inherit" }} />
          </Field>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
            <Btn variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Btn>
            <Btn onClick={save}>Guardar</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ── Actividades ───────────────────────────────────────────────────────────────
const Actividades = ({ actividades, setActividades, tipos, isAdmin }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editAct, setEditAct] = useState(null);
  const [form, setForm] = useState({ nombre: "", fecha: "", tipos: [], recurrencia: "Anual", estado: "Activa", subactividades: [] });
  const [newSub, setNewSub] = useState("");
  const addSub = () => { if (!newSub.trim()) return; setForm(f => ({ ...f, subactividades: [...(f.subactividades||[]), newSub.trim()] })); setNewSub(""); };

  const openNew = () => { setForm({ nombre: "", fecha: "", tipos: [], recurrencia: "Anual", estado: "Activa", subactividades: [], acumulaCreditos: false, valorCredito: 1000, labelCredito: "unidad" }); setEditAct(null); setModalOpen(true); };
  const openEdit = (a) => { setForm({ nombre: a.nombre, fecha: a.fecha, tipos: a.tipos, recurrencia: a.recurrencia, estado: a.estado, subactividades: a.subactividades || [], acumulaCreditos: a.acumulaCreditos || false, valorCredito: a.valorCredito || 1000, labelCredito: a.labelCredito || "unidad" }); setEditAct(a); setModalOpen(true); };
  const del = (id) => { if (window.confirm("¿Eliminar actividad?")) { setActividades(prev => prev.filter(a => a.id !== id)); DB.deleteRow('actividades', { id }); } };
  const toggleTipo = (tid) => setForm(f => ({ ...f, tipos: f.tipos.includes(tid) ? f.tipos.filter(x => x !== tid) : [...f.tipos, tid] }));
  const save = () => {
    if (!form.nombre.trim()) return;
    if (editAct) setActividades(prev => prev.map(a => a.id === editAct.id ? { ...a, ...form } : a));
    else setActividades(prev => [...prev, { ...form, subactividades: form.subactividades || [], id: "act" + Date.now() }]);
    setModalOpen(false);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Actividades</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ color: PALETTE.muted, fontSize: 13 }}>{actividades.length} actividades</span>
          {isAdmin && <Btn onClick={openNew}><Icon name="plus" size={15} />Nueva</Btn>}
        </div>
      </div>
      <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 500 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                {["Nombre", "Fecha", "Tipo(s)", "Recurrencia", "Estado", ""].map(h => (
                  <th key={h} style={{ textAlign: "left", padding: "12px 14px", color: PALETTE.muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...actividades].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(act => (
                <tr key={act.id} style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                  <td style={{ padding: "14px", color: PALETTE.text, fontWeight: 600, fontSize: 13 }}>{act.nombre}</td>
                  <td style={{ padding: "14px", color: PALETTE.muted, fontSize: 13, whiteSpace: "nowrap" }}>{act.fecha}</td>
                  <td style={{ padding: "14px" }}><div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{tipos.filter(t => act.tipos.includes(t.id)).map(t => <Badge key={t.id} text={t.nombre} color={t.color} />)}</div></td>
                  <td style={{ padding: "14px" }}><Badge text={act.recurrencia} color={act.recurrencia === "Anual" ? PALETTE.accent : PALETTE.purple} /></td>
                  <td style={{ padding: "14px" }}><Badge text={act.estado} color={act.estado === "Activa" ? PALETTE.green : act.estado === "Finalizada" ? PALETTE.accent : act.estado === "Suspendida" ? PALETTE.red : PALETTE.muted} /></td>
                  <td style={{ padding: "14px" }}>
                    {isAdmin && <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => openEdit(act)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="edit" size={15} /></button>
                      <button onClick={() => del(act.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={15} /></button>
                    </div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {modalOpen && (
        <Modal title={editAct ? "Editar Actividad" : "Nueva Actividad"} onClose={() => setModalOpen(false)} wide>
          <Field label="Nombre"><Input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} /></Field>
          <Field label="Fecha"><Input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} /></Field>
          <Field label="Tipos (puede seleccionar varios)">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {tipos.map(t => (
                <button key={t.id} onClick={() => toggleTipo(t.id)} style={{ background: form.tipos.includes(t.id) ? t.color + "33" : "transparent", border: `2px solid ${form.tipos.includes(t.id) ? t.color : PALETTE.border}`, borderRadius: 8, padding: "6px 14px", color: form.tipos.includes(t.id) ? t.color : PALETTE.muted, cursor: "pointer", fontSize: 13, fontWeight: 600 }}>{t.nombre}</button>
              ))}
            </div>
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <Field label="Recurrencia"><Select value={form.recurrencia} onChange={e => setForm(f => ({ ...f, recurrencia: e.target.value }))}><option>Anual</option><option>Mensual</option></Select></Field>
            <Field label="Estado"><Select value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}><option>Activa</option><option>No activada</option><option>Finalizada</option><option>Suspendida</option></Select></Field>
          </div>
          {/* Subactividades */}
          <Field label="Subactividades (opcional — para registrar cómo participó cada alumno)">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {(form.subactividades || []).map((s, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, background: subColor(i) + "22", border: `1px solid ${subColor(i)}55`, borderRadius: 20, padding: "4px 12px" }}>
                  <span style={{ color: subColor(i), fontSize: 13, fontWeight: 700 }}>{s}</span>
                  <button onClick={() => setForm(f => ({ ...f, subactividades: f.subactividades.filter((_,j) => j !== i) }))} style={{ background: "none", border: "none", cursor: "pointer", color: subColor(i), fontSize: 16, lineHeight: 1, opacity: 0.7 }}>&#x2715;</button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Input value={newSub} onChange={e => setNewSub(e.target.value)} placeholder="Ej: Jugando, Stand, Barra..." onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addSub(); }}} />
              <Btn variant="ghost" small onClick={addSub}>+ Agregar</Btn>
            </div>
            <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 4 }}>Escribe y presiona Enter o clic en + Agregar</div>
          </Field>
          {/* Créditos */}
          <div style={{ background: PALETTE.bg, borderRadius: 10, padding: 14, border: `1px solid ${PALETTE.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: form.acumulaCreditos ? 14 : 0 }}>
              <button onClick={() => setForm(f => ({ ...f, acumulaCreditos: !f.acumulaCreditos }))} style={{ width: 44, height: 24, borderRadius: 12, background: form.acumulaCreditos ? PALETTE.accent : PALETTE.border, border: "none", cursor: "pointer", position: "relative", flexShrink: 0 }}>
                <span style={{ position: "absolute", top: 3, left: form.acumulaCreditos ? 23 : 3, width: 18, height: 18, borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
              </button>
              <span style={{ color: PALETTE.text, fontSize: 14, fontWeight: 600 }}>¿Acumula créditos?</span>
            </div>
            {form.acumulaCreditos && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 4 }}>
                <Field label="Valor por unidad ($)">
                  <Input type="number" value={form.valorCredito} onChange={e => setForm(f => ({ ...f, valorCredito: parseInt(e.target.value)||0 }))} placeholder="1000" />
                </Field>
                <Field label="Nombre de la unidad">
                  <Input value={form.labelCredito} onChange={e => setForm(f => ({ ...f, labelCredito: e.target.value }))} placeholder="Ej: rifa, merienda..." />
                </Field>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Btn>
            <Btn onClick={save}>Guardar</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ── Participación ─────────────────────────────────────────────────────────────
const Participacion = ({ alumnos, actividades, participacion, setParticipacion, tipos, encuestas, isAdmin }) => {
  const [filterTipo, setFilterTipo] = useState("");
  const [filterEstado, setFilterEstado] = useState("");
  const [filterAct, setFilterAct] = useState("");
  const [sortAp, setSortAp] = useState(false);
  const [sortActId, setSortActId] = useState(null);
  const [showPdfPicker, setShowPdfPicker] = useState(false);
  const [pdfColsExcluded, setPdfColsExcluded] = useState(new Set()); // IDs excluidos del PDF

  // Helper: participó si está en participacion O si respondió la encuesta vinculada
  const partioEn = (act, alumId) => {
    const p = participacion[act.id]?.[alumId];
    if (act.subactividades?.length > 0) {
      return !!(p?.subs?.length > 0);
    }
    if (p === true || p === 1) return true;
    if (!act._encuestaId) return false;
    const enc = (encuestas || []).find(e => e.id === act._encuestaId);
    return !!(enc?.respuestas?.[alumId]);
  };

  const actsFiltradas = actividades
    .filter(a => !filterTipo || a.tipos.includes(filterTipo))
    .filter(a => !filterEstado || a.estado === filterEstado);
  const actsVisibles = actsFiltradas
    .filter(a => !filterAct || a.id === filterAct)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const alumnosOrdenados = [...alumnos].sort((a, b) => {
    if (sortActId) {
      const actSort = actsVisibles.find(x => x.id === sortActId);
      const pa = actSort ? (partioEn(actSort, a.id) ? 1 : 0) : 0;
      const pb = actSort ? (partioEn(actSort, b.id) ? 1 : 0) : 0;
      if (pb !== pa) return pb - pa;
    }
    if (sortAp) return (a.apoderado || "").localeCompare(b.apoderado || "");
    return a.nombre.localeCompare(b.nombre);
  });

  const handleSortAct = (actId) => {
    setSortActId(prev => prev === actId ? null : actId);
    setSortAp(false);
  };

  const [subMenu, setSubMenu] = useState(null); // {actId, alumId, x, y}

  const toggle = (actId, alumId, act) => {
    if (!isAdmin) return;
    if (act?.subactividades?.length > 0) {
      // Show submenu
      setSubMenu(prev => prev?.actId === actId && prev?.alumId === alumId ? null : { actId, alumId });
    } else {
      setParticipacion(prev => ({ ...prev, [actId]: { ...prev[actId], [alumId]: !prev[actId]?.[alumId] } }));
    }
  };

  const toggleSub = (actId, alumId, sub) => {
    setParticipacion(prev => {
      const cur = prev[actId]?.[alumId];
      const arr = cur?.subs ? [...cur.subs] : [];
      const next = arr.includes(sub) ? arr.filter(s => s !== sub) : [...arr, sub];
      return { ...prev, [actId]: { ...prev[actId], [alumId]: { subs: next } } };
    });
  };

  const hasSub = (actId, alumId, sub) => {
    return participacion[actId]?.[alumId]?.subs?.includes(sub) || false;
  };

  const estadoColor = { "Activa": PALETTE.green, "Finalizada": PALETTE.accent, "Suspendida": PALETTE.red, "No activada": PALETTE.muted };

  const exportarPDF = () => {
    const fecha = new Date().toLocaleDateString("es-CL");
    const actsPDF = actsVisibles.filter(a => !pdfColsExcluded.has(a.id));
    const TIPO_ENC = "69feb9c34b383d80660995b2";

    // Split into encuestas and non-encuestas
    const actsEncuesta = actsPDF.filter(a => a.tipos.includes(TIPO_ENC));
    const actsOtras   = actsPDF.filter(a => !a.tipos.includes(TIPO_ENC));

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "letter" });
    const pageW = doc.internal.pageSize.getWidth(); // 215.9mm
    const margin = 4;
    const nameColW = 38;
    const pctColW = 12;

    const displayName = (al) => al.nombres && al.apellidos
      ? al.nombres.split(" ")[0] + " " + al.apellidos.split(" ")[0]
      : al.nombre;

    const makeHead = (acts) => [[
      "Alumno",
      ...acts.map(a => {
        const fechaCorta = a.fecha ? a.fecha.substring(8,10)+"/"+a.fecha.substring(5,7) : "";
        return a.nombre + (fechaCorta ? ` (${fechaCorta})` : "");
      }),
      "% Part."
    ]];

    const makeBody = (acts) => {
      const sorted = [...alumnosOrdenados].sort((a,b) => {
        const pa = acts.filter(act => partioEn(act, a.id)).length;
        const pb = acts.filter(act => partioEn(act, b.id)).length;
        if (pb !== pa) return pb - pa;
        return (a.nombres||a.nombre||"").localeCompare(b.nombres||b.nombre||"","es");
      });
      const rows = sorted.map(al => {
        const partCount = acts.filter(act => partioEn(act, al.id)).length;
        const partPct = acts.length > 0 ? (partCount/acts.length*100).toFixed(1)+"%" : "-";
        return [displayName(al), ...acts.map(act => partioEn(act, al.id) ? "SI" : "-"), partPct];
      });
      // Summary row
      const summary = ["TOTAL", ...acts.map(act => {
        const n = alumnosOrdenados.filter(al => partioEn(act, al.id)).length;
        const p = alumnosOrdenados.length > 0 ? (n/alumnosOrdenados.length*100).toFixed(1) : "0.0";
        return `${n}/${alumnosOrdenados.length} (${p}%)`;
      })];
      const totalAll = sorted.reduce((s,al) => s + acts.filter(act=>partioEn(act,al.id)).length, 0);
      const avgPct = alumnosOrdenados.length > 0 && acts.length > 0 ? (totalAll/(alumnosOrdenados.length*acts.length)*100).toFixed(1)+"%" : "-";
      summary.push(avgPct);
      rows.push(summary);
      return rows;
    };

    const makeColStyles = (nActs) => {
      // Distribute all available width across activity columns, min 6mm, pct col always at right
      const availableForActs = pageW - margin*2 - nameColW - pctColW;
      const actColW = nActs > 0 ? Math.max(6, availableForActs / nActs) : 20;
      const fs = nActs > 12 ? 4.5 : nActs > 6 ? 5 : 5.5;
      const cols = { 0: { halign: "left", cellWidth: nameColW } };
      for (let i = 1; i <= nActs; i++) cols[i] = { cellWidth: actColW, halign: "center" };
      cols[nActs+1] = { cellWidth: pctColW, halign: "center", fontStyle: "bold" };
      return { cols, fs, actColW };
    };

    const addTable = (acts, title, startY) => {
      if (acts.length === 0) return;
      const { cols, fs } = makeColStyles(acts.length);
      const body = makeBody(acts);
      doc.setFontSize(13); doc.setFont("helvetica","bold");
      doc.text(title, margin, startY - 4);
      doc.setFontSize(8); doc.setFont("helvetica","normal"); doc.setTextColor(100);
      doc.text(fecha, pageW - margin - 20, startY - 4);
      doc.setTextColor(0);
      autoTable(doc, {
        head: makeHead(acts), body,
        startY,
        margin: { left: margin, right: margin },
        styles: { fontSize: fs, cellPadding: 0.5, halign: "center", overflow: "linebreak" },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: "bold", fontSize: fs, cellPadding: 0.8, minCellHeight: 12 },
        columnStyles: cols,
        tableWidth: pageW - margin*2,
        didParseCell: (data) => {
          const isSummary = data.section==="body" && data.row.index===body.length-1;
          const isNameCol = data.column.index === 0;
          const isPctCol = data.column.index === body[0].length - 1;
          // Name col slightly bigger
          if (isNameCol && data.section==="body") { data.cell.styles.fontSize = fs + 0.5; }
          // % col bigger, bold and colored for all rows
          if (isPctCol && data.section==="body" && !isSummary) {
            data.cell.styles.fontSize = fs + 0.8;
            data.cell.styles.fontStyle = "bold";
            const val = parseFloat(data.cell.text[0]||"0");
            if (val >= 65) { data.cell.styles.fillColor=[22,163,74]; data.cell.styles.textColor=[255,255,255]; }
            else if (val >= 35) { data.cell.styles.fillColor=[251,146,60]; data.cell.styles.textColor=[0,0,0]; }
            else { data.cell.styles.fillColor=[220,38,38]; data.cell.styles.textColor=[255,255,255]; }
          }
          // Summary row: bold and bigger
          if (isSummary) { data.cell.styles.fontStyle="bold"; data.cell.styles.fontSize = fs + 1; }
          // Color ranges for % Part col in summary
          if (isSummary && isPctCol) {
            const val = parseFloat(data.cell.text[0]||"0");
            data.cell.styles.fontSize = fs + 1.5;
            if (val >= 65) { data.cell.styles.fillColor=[22,163,74]; data.cell.styles.textColor=[255,255,255]; }
            else if (val >= 35) { data.cell.styles.fillColor=[251,146,60]; data.cell.styles.textColor=[0,0,0]; }
            else { data.cell.styles.fillColor=[220,38,38]; data.cell.styles.textColor=[255,255,255]; }
          }
          // Color ranges for activity totals in summary (e.g. "32/45 (71.1%)")
          if (isSummary && !isNameCol && !isPctCol) {
            const m = (data.cell.text[0]||"").match(/[(](\d+\.?\d*)%[)]/);
            if (m) {
              const val = parseFloat(m[1]);
              if (val >= 65) { data.cell.styles.fillColor=[22,163,74]; data.cell.styles.textColor=[255,255,255]; }
              else if (val >= 35) { data.cell.styles.fillColor=[251,146,60]; data.cell.styles.textColor=[0,0,0]; }
              else { data.cell.styles.fillColor=[220,38,38]; data.cell.styles.textColor=[255,255,255]; }
            }
          }
          if (data.section==="body" && !isSummary && data.column.index>0 && data.cell.text[0]==="SI") { data.cell.styles.textColor=[22,163,74]; data.cell.styles.fontStyle="bold"; }
          if (data.section==="body" && !isSummary && data.column.index>0 && data.cell.text[0]==="-") { data.cell.styles.textColor=[180,180,180]; }
        },
        alternateRowStyles: { fillColor: [248,250,252] },
      });
    };

    // Hoja 1: Encuestas
    if (actsEncuesta.length > 0) {
      addTable(actsEncuesta, "GestionEscolar - Encuestas", 14);
    }
    // Hoja 2: Otras actividades
    if (actsOtras.length > 0) {
      if (actsEncuesta.length > 0) doc.addPage();
      addTable(actsOtras, "GestionEscolar - Actividades", 14);
    }
    // If only one type, single page
    if (actsEncuesta.length === 0 && actsOtras.length === 0) return;

    doc.save(`participacion_${fecha.replace(/\//g, "-")}.pdf`);
  };

  return (
    <div>
      <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Participación</h1>
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <Select value={filterTipo} onChange={e => { setFilterTipo(e.target.value); setFilterAct(""); }} style={{ flex: "1 1 150px" }}>
          <option value="">Todos los tipos</option>
          {tipos.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </Select>
        <Select value={filterEstado} onChange={e => { setFilterEstado(e.target.value); setFilterAct(""); }} style={{ flex: "1 1 150px" }}>
          <option value="">Todos los estados</option>
          <option value="Activa">Activa</option>
          <option value="Finalizada">Finalizada</option>
          <option value="Suspendida">Suspendida</option>
          <option value="No activada">No activada</option>
        </Select>
        <Select value={filterAct} onChange={e => setFilterAct(e.target.value)} style={{ flex: "1 1 200px" }}>
          <option value="">Todas las actividades</option>
          {actsFiltradas.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </Select>
        <Btn variant={sortAp ? "primary" : "ghost"} onClick={() => { setSortAp(s => !s); setSortActId(null); }} small>
          {sortAp ? "Por apoderado ✓" : "Ordenar por apoderado"}
        </Btn>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", position: "relative" }}>
          <Btn variant="ghost" small onClick={() => setShowPdfPicker(s => !s)}>
            Columnas PDF {pdfColsExcluded.size > 0 ? `(-${pdfColsExcluded.size})` : ""}
          </Btn>
          <Btn variant="ghost" onClick={exportarPDF} small>
            Exportar PDF
          </Btn>
          {showPdfPicker && (
            <div style={{ position: "absolute", right: 0, top: "110%", background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 12, padding: 16, zIndex: 300, minWidth: 280, maxHeight: 400, overflowY: "auto", boxShadow: "0 4px 20px rgba(0,0,0,0.4)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span style={{ color: PALETTE.muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>Actividades en PDF</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => setPdfColsExcluded(new Set())} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.green, fontSize: 11 }}>Todas</button>
                  <button onClick={() => setPdfColsExcluded(new Set(actsVisibles.filter(a => alumnosOrdenados.filter(al => partioEn(a, al.id)).length === 0).map(a=>a.id)))} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.orange, fontSize: 11 }}>Sin votos</button>
                  <button onClick={() => setPdfColsExcluded(new Set(actsVisibles.map(a=>a.id)))} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red, fontSize: 11 }}>Ninguna</button>
                  <button onClick={() => setShowPdfPicker(false)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted, fontSize: 14 }}>×</button>
                </div>
              </div>
              {actsVisibles.map(a => {
                const excluded = pdfColsExcluded.has(a.id);
                const votos = alumnosOrdenados.filter(al => partioEn(a, al.id)).length;
                const sinVotos = votos === 0;
                return (
                  <label key={a.id} onClick={() => setPdfColsExcluded(prev => { const n = new Set(prev); excluded ? n.delete(a.id) : n.add(a.id); return n; })}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 4px", cursor: "pointer", borderBottom: `1px solid ${PALETTE.border}22`, background: sinVotos ? PALETTE.orange + "0a" : "transparent" }}>
                    <div style={{ width: 16, height: 16, borderRadius: 4, border: `2px solid ${excluded ? PALETTE.border : PALETTE.accent}`, background: excluded ? "transparent" : PALETTE.accent, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {!excluded && <Icon name="check" size={10} color="white" />}
                    </div>
                    <span style={{ color: excluded ? PALETTE.muted : PALETTE.text, fontSize: 12, flex: 1 }}>{a.nombre}</span>
                    <span style={{ color: sinVotos ? PALETTE.orange : PALETTE.muted, fontSize: 10, fontWeight: sinVotos ? 700 : 400 }}>{sinVotos ? "0 votos" : `${votos}/${alumnos.length}`}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {/* Resumen de filtros / orden activo */}
      {(filterTipo || filterEstado || sortActId) && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ color: PALETTE.muted, fontSize: 12 }}>{actsVisibles.length} actividad(es) visible(s)</span>
          {filterTipo && <Badge text={tipos.find(t => t.id === filterTipo)?.nombre || ""} color={tipos.find(t => t.id === filterTipo)?.color || PALETTE.muted} />}
          {filterEstado && <Badge text={filterEstado} color={estadoColor[filterEstado] || PALETTE.muted} />}
          {sortActId && <Badge text={"↕ " + (actsVisibles.find(a => a.id === sortActId)?.nombre || "")} color={PALETTE.accent} />}
        </div>
      )}
      <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ overflowX: "auto", overflowY: "visible" }}>
          <style>{".part-table .sticky-col { position: sticky; left: 0; background: #ffffff; z-index: 2; box-shadow: 2px 0 4px rgba(15,23,42,0.08); }"}</style>
          <table className="part-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: 400 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                <th className="sticky-col" style={{ textAlign: "left", padding: "12px 16px", color: PALETTE.muted, fontSize: 12 }}>Alumno</th>
                {actsVisibles.map(a => {
                  const isActSort = sortActId === a.id;
                  const partCount = alumnos.filter(al => partioEn(a, al.id)).length;
                  return (
                    <th key={a.id} style={{ textAlign: "center", padding: "12px 10px", color: isActSort ? PALETTE.accent : PALETTE.muted, fontSize: 11 }}>
                      <div onClick={() => handleSortAct(a.id)} title="Clic para ordenar por participación"
                        style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", height: 80 }}>
                          <span style={{ fontWeight: isActSort ? 700 : 400 }}>{isActSort ? "↕ " : ""}{a.nombre}</span>
                          {a.fecha && <span style={{ fontSize: 9, color: PALETTE.muted, marginLeft: 4 }}>{a.fecha.substring(8,10)}/{a.fecha.substring(5,7)}</span>}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "center", marginBottom: 2 }}>
                          {tipos.filter(t => a.tipos.includes(t.id)).map(t => (
                            <span key={t.id} style={{ fontSize: 8, color: t.color, fontWeight: 700, background: t.color+"22", borderRadius: 4, padding: "1px 4px" }}>{t.nombre.substring(0,4)}</span>
                          ))}
                        </div>
                        <span style={{ fontSize: 10, color: isActSort ? PALETTE.accent : PALETTE.muted }}>
                          {partCount}/{alumnos.length}
                        </span>
                        <span style={{ fontSize: 10, color: pctColor(Math.round(partCount/alumnos.length*100)), fontWeight: 600 }}>
                          {alumnos.length > 0 ? (partCount/alumnos.length*100).toFixed(1) + "%" : ""}
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th style={{ textAlign: "center", padding: "12px 6px", color: PALETTE.accent, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>% Part.</th>
              </tr>
            </thead>
            <tbody>
              {alumnosOrdenados.map(al => {
                const alPartCount = actsVisibles.filter(act => partioEn(act, al.id)).length;
                const alPct = actsVisibles.length > 0 ? (alPartCount/actsVisibles.length*100).toFixed(1) : "0.0";
                return (
                <tr key={al.id} style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                  <td className="sticky-col" style={{ padding: "12px 16px", color: PALETTE.text, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>{al.nombres && al.apellidos ? al.nombres + " " + al.apellidos : al.nombre}</td>
                  {actsVisibles.map(act => {
                    const partio = partioEn(act, al.id);
                    const esEncuesta = !!act._encuestaId;
                    const isActSort = sortActId === act.id;
                    const hasSubs = act.subactividades?.length > 0;
                    const curSubs = participacion[act.id]?.[al.id]?.subs || [];
                    const isSubMenuOpen = subMenu?.actId === act.id && subMenu?.alumId === al.id;
                    return (
                      <td key={act.id} style={{ textAlign: "center", padding: "8px 6px", background: isActSort ? PALETTE.accent + "08" : "transparent", position: "relative" }}>
                        {hasSubs ? (
                          <div style={{ position: "relative", display: "inline-block" }}>
                            <button onClick={() => isAdmin && toggle(act.id, al.id, act)}
                              style={{ background: curSubs.length > 0 ? PALETTE.green + "22" : PALETTE.red + "22", border: `2px solid ${curSubs.length > 0 ? PALETTE.green : PALETTE.red}`, borderRadius: 8, padding: "2px 6px", cursor: isAdmin ? "pointer" : "default", minWidth: 32, minHeight: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 2, flexWrap: "wrap" }}>
                              {curSubs.length > 0
                                ? curSubs.map((s,i) => {
                                    const rank = act.subactividades.indexOf(s);
                                    return <span key={s} style={{ fontSize: 9, fontWeight: 700, color: subColor(rank) }}>{s.substring(0,3).toUpperCase()}</span>;
                                  })
                                : <Icon name="x" size={12} color={PALETTE.red} />
                              }
                            </button>
                            {isSubMenuOpen && (
                              <div style={{ position: "absolute", top: "110%", left: "50%", transform: "translateX(-50%)", background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 10, padding: 10, zIndex: 500, minWidth: 140, boxShadow: "0 4px 20px rgba(0,0,0,0.4)" }}>
                                <div style={{ color: PALETTE.muted, fontSize: 10, marginBottom: 6, fontWeight: 700, textTransform: "uppercase" }}>{act.nombre.substring(0,20)}</div>
                                {act.subactividades.map((s, i) => (
                                  <label key={s} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", cursor: "pointer" }}>
                                    <input type="checkbox" checked={hasSub(act.id, al.id, s)} onChange={() => toggleSub(act.id, al.id, s)} />
                                    <span style={{ color: subColor(i), fontSize: 12, fontWeight: 600 }}>{s}</span>
                                  </label>
                                ))}
                                <button onClick={() => setSubMenu(null)} style={{ marginTop: 6, width: "100%", background: PALETTE.border, border: "none", borderRadius: 6, color: PALETTE.text, fontSize: 11, padding: "4px 0", cursor: "pointer" }}>Cerrar</button>
                              </div>
                            )}
                          </div>
                        ) : act.acumulaCreditos ? (
                          <div style={{ position: "relative", display: "inline-block" }}>
                            <button onClick={() => isAdmin && setSubMenu(prev => prev?.actId===act.id&&prev?.alumId===al.id ? null : {actId:act.id,alumId:al.id})}
                              style={{ background: (participacion[act.id]?.[al.id]?.cantidad||0)>0 ? PALETTE.accent+"33" : PALETTE.red+"11", border: `2px solid ${(participacion[act.id]?.[al.id]?.cantidad||0)>0 ? PALETTE.accent : PALETTE.red}`, borderRadius: 8, padding: "2px 8px", cursor: isAdmin?"pointer":"default", minWidth: 32, minHeight: 28, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              {(participacion[act.id]?.[al.id]?.cantidad||0) > 0
                                ? <span style={{ fontSize: 10, fontWeight: 700, color: PALETTE.accent }}>{participacion[act.id][al.id].cantidad} {act.labelCredito||"u"}</span>
                                : <Icon name="x" size={12} color={PALETTE.red} />}
                            </button>
                            {subMenu?.actId===act.id && subMenu?.alumId===al.id && (
                              <div style={{ position: "absolute", top: "110%", left: "50%", transform: "translateX(-50%)", background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 10, padding: 12, zIndex: 500, minWidth: 180, boxShadow: "0 4px 20px rgba(0,0,0,0.4)" }}>
                                <div style={{ color: PALETTE.muted, fontSize: 10, marginBottom: 8, fontWeight: 700 }}>{act.nombre.substring(0,24)}</div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                                  <span style={{ color: PALETTE.text, fontSize: 12 }}>Cantidad de {act.labelCredito||"unidades"}:</span>
                                  <input type="number" min="0" value={participacion[act.id]?.[al.id]?.cantidad||0}
                                    onChange={e => {
                                      const val = parseInt(e.target.value)||0;
                                      setParticipacion(prev => { const ex = prev[act.id]?.[al.id]||{}; return {...prev,[act.id]:{...prev[act.id],[al.id]:{...ex,cantidad:val}}}; });
                                    }}
                                    style={{ width: 60, background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 6, padding: "4px 8px", color: PALETTE.text, fontSize: 13, fontWeight: 700, outline: "none", textAlign: "center" }} />
                                </div>
                                <div style={{ color: PALETTE.muted, fontSize: 11 }}>= ${((participacion[act.id]?.[al.id]?.cantidad||0)*act.valorCredito).toLocaleString("es-CL")}</div>
                                <button onClick={() => setSubMenu(null)} style={{ marginTop: 8, width: "100%", background: PALETTE.border, border: "none", borderRadius: 6, color: PALETTE.text, fontSize: 11, padding: "4px 0", cursor: "pointer" }}>Cerrar</button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <button onClick={() => !esEncuesta && toggle(act.id, al.id, act)} style={{ background: partio ? PALETTE.green + "22" : PALETTE.red + "22", border: `2px solid ${partio ? PALETTE.green : PALETTE.red}`, borderRadius: "50%", width: 32, height: 32, cursor: (isAdmin && !esEncuesta) ? "pointer" : "default", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                            <Icon name={partio ? "check" : "x"} size={14} color={partio ? PALETTE.green : PALETTE.red} />
                          </button>
                        )}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: "center", padding: "8px 6px", color: pctColor(parseFloat(alPct)), fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{alPct}%</td>
                </tr>
              );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ── Encuestas ─────────────────────────────────────────────────────────────────
const TIPO_ENCUESTA_ID = "69feb9c34b383d80660995b2";

const Encuestas = ({ alumnos, encuestas, setEncuestas, actividades, setActividades, isAdmin }) => {
  const [expandId, setExpandId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editEnc, setEditEnc] = useState(null);
  const [form, setForm] = useState({ nombre: "", fecha: "", descripcion: "", estado: "Abierta", opciones: [{ id: "o1", texto: "" }, { id: "o2", texto: "" }] });

  const openNew = () => { setForm({ nombre: "", fecha: "", descripcion: "", estado: "Abierta", opciones: [{ id: "op1", texto: "" }, { id: "op2", texto: "" }] }); setEditEnc(null); setModalOpen(true); };
  const openEdit = (e) => { setForm({ nombre: e.nombre, fecha: e.fecha || "", descripcion: e.descripcion, estado: e.estado, opciones: [...e.opciones] }); setEditEnc(e); setModalOpen(true); };
  const del = (id) => {
    if (window.confirm("¿Eliminar encuesta?")) {
      setEncuestas(prev => prev.filter(e => e.id !== id));
      setActividades(prev => prev.filter(a => a._encuestaId !== id));
      DB.deleteRow('encuestas', { id });
      // Also delete linked activity
      DB.getAll('actividades').then(acts => {
        const linked = acts?.find(a => a.encuesta_id === id);
        if (linked) DB.deleteRow('actividades', { id: linked.id });
      });
    }
  };

  const vincularComoActividad = (enc) => {
    // Check if already linked
    const yaExiste = actividades.some(a => a._encuestaId === enc.id);
    if (yaExiste) {
      // Update existing
      const estadoAct = enc.estado === "Abierta" ? "Activa" : enc.estado === "Cerrada" ? "Finalizada" : "No activada";
      setActividades(prev => prev.map(a => a._encuestaId === enc.id
        ? { ...a, nombre: enc.nombre, fecha: enc.fecha || a.fecha, estado: estadoAct, descripcion: enc.descripcion }
        : a
      ));
      alert("Actividad actualizada correctamente.");
    } else {
      const estadoAct = enc.estado === "Abierta" ? "Activa" : enc.estado === "Cerrada" ? "Finalizada" : "No activada";
      setActividades(prev => [...prev, {
        id: "act" + Date.now(),
        nombre: enc.nombre,
        fecha: enc.fecha || "",
        tipos: [TIPO_ENCUESTA_ID],
        recurrencia: "Mensual",
        estado: estadoAct,
        descripcion: enc.descripcion || "",
        _encuestaId: enc.id,
      }]);
      alert("Actividad creada y vinculada correctamente.");
    }
  };
  const save = () => {
    if (!form.nombre.trim()) return;
    const ops = form.opciones.filter(o => o.texto.trim());
    // Map encuesta estado -> actividad estado
    const estadoAct = form.estado === "Abierta" ? "Activa" : form.estado === "Cerrada" ? "Finalizada" : "No activada";
    if (editEnc) {
      setEncuestas(prev => prev.map(e => e.id === editEnc.id ? { ...e, ...form, opciones: ops } : e));
      // Update linked activity if exists
      setActividades(prev => prev.map(a => a._encuestaId === editEnc.id
        ? { ...a, nombre: form.nombre, fecha: form.fecha || a.fecha, estado: estadoAct, descripcion: form.descripcion }
        : a
      ));
    } else {
      const newId = "enc" + Date.now();
      const actId = "act" + Date.now();
      setEncuestas(prev => [...prev, { ...form, id: newId, opciones: ops, respuestas: {} }]);
      // Auto-create linked activity
      setActividades(prev => [...prev, {
        id: actId,
        nombre: form.nombre,
        fecha: form.fecha || "",
        tipos: [TIPO_ENCUESTA_ID],
        recurrencia: "Mensual",
        estado: estadoAct,
        descripcion: form.descripcion || "",
        _encuestaId: newId,
      }]);
    }
    setModalOpen(false);
  };

  // Sin duplicados: alumnoId es clave única, cambiar respuesta sobreescribe
  const registrarRespuesta = (encId, alumId, opId) => {
    if (!isAdmin) return;
    setEncuestas(prev => prev.map(e => {
      if (e.id !== encId) return e;
      const respuestas = { ...e.respuestas };
      if (respuestas[alumId] === opId) delete respuestas[alumId];
      else respuestas[alumId] = opId;
      return { ...e, respuestas };
    }));
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Encuestas</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>

          {isAdmin && <Btn onClick={openNew}><Icon name="plus" size={15} />Nueva Encuesta</Btn>}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {[...encuestas].sort((a,b) => (b.fecha||"").localeCompare(a.fecha||"")).map(enc => {
          const totalResp = Object.keys(enc.respuestas || {}).length;
          const isExpanded = expandId === enc.id;
          return (
            <div key={enc.id} style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, cursor: "pointer" }} onClick={() => setExpandId(isExpanded ? null : enc.id)}>
                  <Icon name="chevron" size={16} color={PALETTE.muted} />
                  <div>
                    <div style={{ color: PALETTE.text, fontWeight: 700, fontSize: 15 }}>{enc.nombre}</div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
                      <Badge text={enc.estado} color={enc.estado === "Abierta" ? PALETTE.green : PALETTE.muted} />
                      {enc.fecha && <span style={{ color: PALETTE.muted, fontSize: 12 }}>{enc.fecha}</span>}
                      <span style={{ color: PALETTE.muted, fontSize: 12 }}>{enc.descripcion}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <span style={{ color: PALETTE.muted, fontSize: 13 }}>{totalResp}/{alumnos.length} resp.</span>
                  {isAdmin && <>
                    <button onClick={() => openEdit(enc)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="edit" size={15} /></button>
                    <button onClick={() => del(enc.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={15} /></button>
                  </>}
                </div>
              </div>
              {isExpanded && (
                <div style={{ borderTop: `1px solid ${PALETTE.border}`, padding: 20 }}>
                  <div style={{ background: PALETTE.bg, borderRadius: 12, padding: 16, marginBottom: 20 }}>
                    <div style={{ color: PALETTE.muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>Resultados</div>
                    <div style={{ color: PALETTE.text, fontWeight: 700, marginBottom: 12 }}>{enc.descripcion}</div>
                    {enc.opciones.map((op, i) => {
                      const votos = Object.values(enc.respuestas || {}).filter(r => r === op.id).length;
                      const p = pct(votos, totalResp);
                      const col = [PALETTE.accent, PALETTE.red, PALETTE.green, PALETTE.purple][i % 4];
                      return (
                        <div key={op.id} style={{ marginBottom: 12 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                            <Badge text={op.texto} color={col} />
                            <span style={{ color: PALETTE.muted, fontSize: 13 }}>{votos} votos · {p}%</span>
                          </div>
                          <div style={{ background: PALETTE.border, borderRadius: 4, height: 6 }}>
                            <div style={{ background: col, width: p + "%", height: "100%", borderRadius: 4, transition: "width 0.5s" }} />
                          </div>
                        </div>
                      );
                    })}
                    <div style={{ color: PALETTE.muted, fontSize: 12, marginTop: 8 }}>Total respondido: {totalResp} / {alumnos.length}</div>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                        <th style={{ textAlign: "left", padding: "8px 0", color: PALETTE.muted, fontSize: 11 }}>Alumno</th>
                        {enc.opciones.map((op, i) => <th key={op.id} style={{ textAlign: "center", padding: "8px 10px", color: [PALETTE.accent, PALETTE.red, PALETTE.green, PALETTE.purple][i % 4], fontSize: 11 }}>{op.texto}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {[...alumnos].sort((a,b) => { const na = a.nombres || a.nombre.split(" ").slice(-1)[0] || ""; const nb = b.nombres || b.nombre.split(" ").slice(-1)[0] || ""; return na.localeCompare(nb,"es"); }).map(al => (
                        <tr key={al.id} style={{ borderBottom: `1px solid ${PALETTE.border}` }}>
                          <td style={{ padding: "10px 0", color: PALETTE.text, fontSize: 13, fontWeight: 600 }}>{al.nombre}</td>
                          {enc.opciones.map((op, i) => {
                            const col = [PALETTE.accent, PALETTE.red, PALETTE.green, PALETTE.purple][i % 4];
                            const selected = enc.respuestas?.[al.id] === op.id;
                            return (
                              <td key={op.id} style={{ textAlign: "center", padding: 10 }}>
                                <button onClick={() => registrarRespuesta(enc.id, al.id, op.id)} style={{ width: 28, height: 28, borderRadius: "50%", background: selected ? col + "33" : "transparent", border: `2px solid ${selected ? col : PALETTE.border}`, cursor: isAdmin ? "pointer" : "default", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                                  {selected && <Icon name="check" size={13} color={col} />}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {modalOpen && (
        <Modal title={editEnc ? "Editar Encuesta" : "Nueva Encuesta"} onClose={() => setModalOpen(false)}>
          <Field label="Nombre"><Input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} /></Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Fecha"><Input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} /></Field>
            <Field label="Estado"><Select value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}><option>Abierta</option><option>Cerrada</option></Select></Field>
          </div>
          <Field label="Descripción / Pregunta"><Input value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))} /></Field>
          <Field label="Opciones de respuesta">
            {form.opciones.map((op, i) => (
              <div key={op.id} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <Input value={op.texto} onChange={e => setForm(f => ({ ...f, opciones: f.opciones.map(o => o.id === op.id ? { ...o, texto: e.target.value } : o) }))} placeholder={`Opción ${i + 1}`} />
                {form.opciones.length > 2 && <button onClick={() => setForm(f => ({ ...f, opciones: f.opciones.filter(o => o.id !== op.id) }))} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={15} /></button>}
              </div>
            ))}
            <Btn variant="ghost" small onClick={() => setForm(f => ({ ...f, opciones: [...f.opciones, { id: "op" + Date.now(), texto: "" }] }))}><Icon name="plus" size={13} />Agregar opción</Btn>
          </Field>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Btn>
            <Btn onClick={save}>Guardar</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ── Tipos de Actividad ────────────────────────────────────────────────────────
const TiposActividad = ({ tipos, setTipos, isAdmin }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editTipo, setEditTipo] = useState(null);
  const [form, setForm] = useState({ nombre: "", color: "#3b82f6" });
  const COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#ec4899", "#06b6d4", "#6b7280"];

  const save = () => {
    if (!form.nombre.trim()) return;
    if (editTipo) setTipos(prev => prev.map(t => t.id === editTipo.id ? { ...t, ...form } : t));
    else setTipos(prev => [...prev, { ...form, id: "t" + Date.now() }]);
    setModalOpen(false);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Tipos de Actividad</h1>
        {isAdmin && <Btn onClick={() => { setForm({ nombre: "", color: "#3b82f6" }); setEditTipo(null); setModalOpen(true); }}><Icon name="plus" size={15} />Nuevo Tipo</Btn>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
        {tipos.map(t => (
          <div key={t.id} style={{ background: PALETTE.card, border: `2px solid ${t.color}44`, borderRadius: 14, padding: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 14, height: 14, borderRadius: "50%", background: t.color }} />
              <span style={{ color: PALETTE.text, fontWeight: 600 }}>{t.nombre}</span>
            </div>
            {isAdmin && <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => { setForm({ nombre: t.nombre, color: t.color }); setEditTipo(t); setModalOpen(true); }} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="edit" size={14} /></button>
              <button onClick={() => { if (window.confirm("¿Eliminar tipo?")) { setTipos(prev => prev.filter(x => x.id !== t.id)); DB.deleteRow('tipos', { id: t.id }); } }} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={14} /></button>
            </div>}
          </div>
        ))}
      </div>
      {modalOpen && (
        <Modal title={editTipo ? "Editar Tipo" : "Nuevo Tipo"} onClose={() => setModalOpen(false)}>
          <Field label="Nombre"><Input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} /></Field>
          <Field label="Color">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              {COLORS.map(c => <button key={c} onClick={() => setForm(f => ({ ...f, color: c }))} style={{ width: 32, height: 32, borderRadius: "50%", background: c, border: form.color === c ? "3px solid white" : "none", cursor: "pointer" }} />)}
            </div>
            <Input type="color" value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} style={{ height: 40 }} />
          </Field>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Btn>
            <Btn onClick={save}>Guardar</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ── Estadísticas ──────────────────────────────────────────────────────────────
const ESTADOS_CONTABLES = ["Activa", "Finalizada"];

const RankingTable = ({ lista, totalActs, label, color, bottom }) => (
  <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden", marginBottom: 24 }}>
    <div style={{ padding: "14px 20px", borderBottom: `1px solid ${PALETTE.border}`, display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 16 }}>{bottom ? "📉" : "📈"}</span>
      <span style={{ color: PALETTE.text, fontWeight: 700, fontSize: 14 }}>{label}</span>
    </div>
    {lista.map((al, i) => (
      <div key={al.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 20px", borderBottom: i < lista.length - 1 ? `1px solid ${PALETTE.border}` : "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ color: PALETTE.muted, fontWeight: 800, fontSize: 15, width: 24 }}>#{i + 1}</span>
          <span style={{ color: PALETTE.text, fontSize: 13 }}>{al.nombres && al.apellidos ? al.nombres + " " + al.apellidos : al.nombre}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ color: color || pctColor(al.pct), fontWeight: 700, fontSize: 13 }}>{al.done}/{totalActs}</span>
          <span style={{ color: color || pctColor(al.pct), fontSize: 12 }}>({al.pct}%)</span>
          <div style={{ background: PALETTE.border, borderRadius: 4, height: 6, width: 70 }}>
            <div style={{ background: color || pctColor(al.pct), width: al.pct + "%", height: "100%", borderRadius: 4 }} />
          </div>
        </div>
      </div>
    ))}
  </div>
);

const Estadisticas = ({ alumnos, actividades, participacion, tipos }) => {
  const [tipoDetalle, setTipoDetalle] = useState(null); // null = general, tipoId = por tipo
  const [topN, setTopN] = useState(5);

  const actsContables = actividades.filter(a => ESTADOS_CONTABLES.includes(a.estado));

  // General ranking
  const rankingGeneral = alumnos.map(al => {
    const done = actsContables.filter(act => participacion[act.id]?.[al.id]).length;
    return { ...al, done, pct: pct(done, actsContables.length) };
  }).sort((a, b) => b.done - a.done);

  // By tipo — with detail per activity
  const byTipo = tipos.map(t => {
    const acts = actsContables.filter(a => a.tipos.includes(t.id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const totalPart = acts.reduce((s, act) => s + alumnos.filter(al => participacion[act.id]?.[al.id]).length, 0);
    const actsDetalle = acts.map(act => {
      const n = alumnos.filter(al => participacion[act.id]?.[al.id]).length;
      return { ...act, n, pct: pct(n, alumnos.length) };
    });
    return { ...t, acts: acts.length, pct: pct(totalPart, acts.length * alumnos.length), actsDetalle };
  });

  // Ranking by selected tipo
  const tipoActual = tipos.find(t => t.id === tipoDetalle);
  const actsDelTipo = tipoActual ? actsContables.filter(a => a.tipos.includes(tipoDetalle)) : actsContables;
  const totalActsTipo = actsDelTipo.length;
  const rankingTipo = alumnos.map(al => {
    const done = actsDelTipo.filter(act => participacion[act.id]?.[al.id]).length;
    return { ...al, done, pct: pct(done, totalActsTipo) };
  }).sort((a, b) => b.done - a.done);

  const topLista = rankingTipo.slice(0, topN);
  const bottomLista = [...rankingTipo].reverse().slice(0, topN);
  const totalActsActual = totalActsTipo;

  return (
    <div>
      <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, marginBottom: 24 }}>Estadísticas</h1>

      {/* Participación global por tipo + detalle por actividad */}
      <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>Participación por tipo de actividad</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 24 }}>
        {byTipo.filter(t => t.acts > 0).map(t => (
          <div key={t.id} style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
            {/* Tipo header */}
            <div style={{ padding: "16px 20px", borderBottom: `1px solid ${PALETTE.border}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: t.color }} />
                  <span style={{ color: PALETTE.text, fontWeight: 700, fontSize: 14 }}>{t.nombre}</span>
                  <span style={{ color: PALETTE.muted, fontSize: 11 }}>({t.acts} actividad{t.acts !== 1 ? "es" : ""})</span>
                </div>
                <span style={{ color: pctColor(t.pct), fontWeight: 800, fontSize: 14 }}>{t.pct}%</span>
              </div>
              <div style={{ background: PALETTE.border, borderRadius: 6, height: 8 }}>
                <div style={{ background: t.color, width: t.pct + "%", height: "100%", borderRadius: 6, transition: "width 0.6s" }} />
              </div>
            </div>
            {/* Detalle por actividad */}
            {t.actsDetalle.map((act, i) => (
              <div key={act.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 20px", borderBottom: i < t.actsDetalle.length - 1 ? `1px solid ${PALETTE.border}` : "none", background: i % 2 === 0 ? "transparent" : PALETTE.bg + "66" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: PALETTE.text, fontSize: 13 }}>{act.nombre}</div>
                  <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 1 }}>{act.fecha}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <div style={{ background: PALETTE.border, borderRadius: 4, height: 5, width: 80 }}>
                    <div style={{ background: pctColor(act.pct), width: act.pct + "%", height: "100%", borderRadius: 4 }} />
                  </div>
                  <span style={{ color: pctColor(act.pct), fontWeight: 700, fontSize: 12, minWidth: 36, textAlign: "right" }}>{act.n}/{alumnos.length}</span>
                  <span style={{ color: pctColor(act.pct), fontSize: 11, minWidth: 38, textAlign: "right" }}>({act.pct}%)</span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Filtros ranking */}
      <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>Ranking de participación de alumnos</h3>
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <Select value={tipoDetalle || ""} onChange={e => setTipoDetalle(e.target.value || null)} style={{ flex: "1 1 180px" }}>
          <option value="">General (todas las actividades)</option>
          {tipos.filter(t => actsContables.some(a => a.tipos.includes(t.id))).map(t => (
            <option key={t.id} value={t.id}>{t.nombre}</option>
          ))}
        </Select>
        <Select value={topN} onChange={e => setTopN(Number(e.target.value))} style={{ flex: "0 0 120px" }}>
          <option value={5}>Top 5</option>
          <option value={10}>Top 10</option>
          <option value={alumnos.length}>Todos</option>
        </Select>
      </div>

      {/* Indicador filtro activo */}
      {tipoActual && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Badge text={tipoActual.nombre} color={tipoActual.color} />
          <span style={{ color: PALETTE.muted, fontSize: 12 }}>{totalActsTipo} actividad(es) contabilizada(s)</span>
        </div>
      )}

      {/* Más participativos */}
      <RankingTable lista={topLista} totalActs={totalActsActual} label={`Más participativos${tipoActual ? " — " + tipoActual.nombre : ""}`} bottom={false} />

      {/* Menos participativos */}
      <RankingTable lista={bottomLista} totalActs={totalActsActual} label={`Menos participativos${tipoActual ? " — " + tipoActual.nombre : ""}`} color={PALETTE.red} bottom={true} />
    </div>
  );
};

// ── Acceso con Google (Supabase Auth) ─────────────────────────────────────────
const NAV_ITEMS = [
  { id: "dashboard",    label: "Dashboard",          icon: "dashboard"     },
  { id: "alumnos",      label: "Alumnos",            icon: "users"         },
  { id: "actividades",  label: "Actividades",        icon: "activity"      },
  { id: "participacion",label: "Participación",      icon: "participation" },
  { id: "encuestas",    label: "Encuestas",          icon: "survey"        },
  { id: "estadisticas", label: "Estadísticas",       icon: "stats"         },
  { id: "tipos",        label: "Tipos de Actividad", icon: "tag"           },
  { id: "ficha",        label: "Fichas",             icon: "users"         },
  { id: "colaboraciones", label: "Colaboraciones",   icon: "tag"           },
  { id: "aprendo",      label: "¡Aprendo!",          icon: "stats"         },
  { id: "presupuestos", label: "Presupuestos",       icon: "tag", externo: "https://presupuestos-olive.vercel.app/?desde=gestion" }, // app aparte: se abre en otra pestaña
  { id: "archivos",     label: "Archivos",           icon: "folder"        }, // solo administradores y directivos
  { id: "usuarios",     label: "Usuarios",           icon: "shield"        },
];

// Secciones que se pueden mostrar/ocultar a los apoderados
const NAV_SECCIONES = NAV_ITEMS.filter(n => !["usuarios", "presupuestos", "archivos"].includes(n.id));

// Página con la que entra cada perfil
const paginaInicial = (rol) => rol === "collab" ? "colaboraciones" : rol === "alumno" ? "aprendo" : rol === "directivo" ? "actividades" : "dashboard";

const SEED_VISIBILITY = {
  dashboard: true, alumnos: true, actividades: true,
  participacion: true, encuestas: true, estadisticas: true,
  tipos: false, usuarios: false,
};

// Secciones que ve un directivo si el administrador no ha configurado otra cosa
const DIRECTIVO_POR_DEFECTO = { actividades: true, aprendo: true, presupuestos: true, archivos: true };

const Cargando = ({ texto = "Cargando..." }) => (
  <div style={{ minHeight: "100vh", background: PALETTE.bg, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
    <div style={{ width: 40, height: 40, border: `4px solid ${PALETTE.border}`, borderTop: `4px solid ${PALETTE.accent}`, borderRadius: "50%", animation: "spin 1s linear infinite" }} />
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    <span style={{ color: PALETTE.muted, fontSize: 14 }}>{texto}</span>
  </div>
);

const TarjetaAcceso = ({ children }) => (
  <div style={{ minHeight: "100vh", background: PALETTE.bg, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
    <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 20, padding: 40, width: "100%", maxWidth: 400, textAlign: "center" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 28 }}>
        <div style={{ background: PALETTE.accent, borderRadius: 12, padding: 10 }}><Icon name="graduacion" size={22} color="white" /></div>
        <div style={{ color: PALETTE.text, fontWeight: 800, fontSize: 20 }}>GestiónEscolar</div>
      </div>
      {children}
    </div>
  </div>
);

// Inicio de sesión con Google (Supabase Auth)
const LoginGoogle = () => {
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");

  const entrarConClave = async (e) => {
    e.preventDefault();
    setCargando(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave });
    if (error) {
      setError(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : "No se pudo iniciar sesión: " + error.message);
      setCargando(false);
    }
  };

  const entrar = async () => {
    setCargando(true); setError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
    });
    if (error) { setError("No se pudo iniciar sesión: " + error.message); setCargando(false); }
  };

  return (
    <TarjetaAcceso>
      <div style={{ color: PALETTE.muted, fontSize: 14, marginBottom: 24 }}>
        Ingresa con tu correo y contraseña, o con tu cuenta de Google. Tu acceso debe ser aprobado por un administrador.
      </div>
      <form onSubmit={entrarConClave} style={{ textAlign: "left" }}>
        <Field label="Correo">
          <Input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@correo.cl" autoComplete="email" />
        </Field>
        <Field label="Contraseña">
          <Input type="password" required value={clave} onChange={e => setClave(e.target.value)} autoComplete="current-password" />
        </Field>
        <button type="submit" disabled={cargando}
          style={{ width: "100%", background: PALETTE.accent, color: "white", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 15, fontWeight: 700, cursor: cargando ? "wait" : "pointer", opacity: cargando ? 0.7 : 1 }}>
          {cargando ? "Ingresando..." : "Ingresar"}
        </button>
      </form>
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: PALETTE.muted, fontSize: 13, margin: "18px 0" }}>
        <div style={{ flex: 1, height: 1, background: PALETTE.border }} />o<div style={{ flex: 1, height: 1, background: PALETTE.border }} />
      </div>
      <button onClick={entrar} disabled={cargando}
        style={{ width: "100%", background: "white", color: "#1f2937", border: `1px solid ${PALETTE.border}`, borderRadius: 10, padding: "12px 16px", fontSize: 15, fontWeight: 700, cursor: cargando ? "wait" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, opacity: cargando ? 0.7 : 1 }}>
        <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
        {cargando ? "Redirigiendo..." : "Continuar con Google"}
      </button>
      {error && <div style={{ color: PALETTE.red, fontSize: 13, marginTop: 14 }}>{error}</div>}
    </TarjetaAcceso>
  );
};

// Pantalla para quien entró con Google pero aún no tiene acceso aprobado
const PantallaAcceso = ({ acceso, error, email, onRefresh, onLogout }) => {
  const estado = acceso?.estado;
  const info = error
    ? { icono: "⚠️", titulo: "No se pudo verificar tu acceso", texto: error }
    : estado === "rechazado"
    ? { icono: "⛔", titulo: "Solicitud rechazada", texto: "Un administrador no aprobó tu acceso. Si crees que es un error, contáctalo directamente." }
    : estado === "bloqueado"
    ? { icono: "🔒", titulo: "Acceso bloqueado", texto: "Tu acceso fue bloqueado. Contacta al administrador del curso." }
    : { icono: "⏳", titulo: "Solicitud pendiente", texto: "Tu solicitud de acceso fue enviada. Un administrador debe aprobarla antes de que puedas ver la información del curso." };
  return (
    <TarjetaAcceso>
      <div style={{ fontSize: 42, marginBottom: 10 }}>{info.icono}</div>
      <div style={{ color: PALETTE.text, fontWeight: 800, fontSize: 18, marginBottom: 8 }}>{info.titulo}</div>
      <div style={{ color: PALETTE.muted, fontSize: 14, marginBottom: 6 }}>{info.texto}</div>
      {email && <div style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 22 }}>Cuenta: <strong style={{ color: PALETTE.text }}>{email}</strong></div>}
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        {(estado === "pendiente" || error) && <Btn onClick={onRefresh}>Revisar de nuevo</Btn>}
        <Btn variant="ghost" onClick={onLogout}>Usar otra cuenta</Btn>
      </div>
    </TarjetaAcceso>
  );
};

// ── Usuarios ──────────────────────────────────────────────────────────────────
const ROL_LABEL = { admin: "Administrador", viewer: "Solo vista", collab: "Colaboraciones", alumno: "Alumno", directivo: "Directivo" };
const ROL_COLOR = { admin: PALETTE.accent, viewer: PALETTE.green, collab: PALETTE.orange, alumno: PALETTE.green, directivo: PALETTE.purple };
const ESTADO_COLOR = { pendiente: PALETTE.orange, aprobado: PALETTE.green, rechazado: PALETTE.red, bloqueado: PALETTE.red };

const Usuarios = ({ visibility, setVisibility, alumnos, miEmail, gruposCfg, setGruposCfg }) => {
  const [tabU, setTabU] = useState("solicitudes"); // solicitudes | accesos | grupos | secciones
  const [nuevoGrupo, setNuevoGrupo] = useState("");
  const [accesos, setAccesos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [editando, setEditando] = useState(null); // { email, nombre, rol, alum_id, aprobando }
  const [guardando, setGuardando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    const { data, error } = await supabase.from("accesos").select("*").order("solicitado_en", { ascending: false });
    if (error) setError("No se pudo cargar la lista: " + error.message);
    else { setAccesos(data || []); setError(""); }
    setCargando(false);
  };
  useEffect(() => { cargar(); }, []);

  const resolver = async (email, estado, rol = null, alum_id = null) => {
    setGuardando(true); setError("");
    const { error } = await supabase.rpc("resolver_acceso", { p_email: email, p_estado: estado, p_rol: rol, p_alum_id: alum_id });
    setGuardando(false);
    if (error) { setError(error.message); return false; }
    await cargar();
    return true;
  };

  const guardarEdicion = async () => {
    const ok = await resolver(editando.email, "aprobado", editando.rol, ["alumno", "viewer", "directivo"].includes(editando.rol) ? editando.alum_id : "");
    if (!ok) return;
    // Alumno fuera del curso (solo roles que pueden tener alumno asociado y sin alumno del curso elegido)
    const conAlumno = ["alumno", "viewer", "directivo"].includes(editando.rol) && !editando.alum_id;
    const nuevoExt = conAlumno ? (editando.alumno_externo || "").trim() : "";
    const previoExt = (accesos.find(a => a.email === editando.email)?.alumno_externo || "").trim();
    if (nuevoExt !== previoExt) {
      setGuardando(true);
      const { error } = await supabase.rpc("asignar_alumno_externo", { p_email: editando.email, p_nombre: nuevoExt });
      setGuardando(false);
      if (error) { setError("No se pudo guardar el alumno fuera del curso: " + error.message + " (¿ejecutaste supabase_externo.sql?)"); return; }
    }
    // Grupos: solo si hay grupos creados o la persona ya tenía alguno
    if (grupos.length > 0 || (editando.grupos || []).length > 0) {
      const ids = editando.rol === "admin" ? [] : (editando.grupos || []).filter(id => grupos.some(g => g.id === id));
      setGuardando(true);
      const { error } = await supabase.rpc("asignar_grupos", { p_email: editando.email, p_grupos: ids });
      setGuardando(false);
      if (error) { setError("No se pudieron guardar los grupos: " + error.message); return; }
      await cargar();
    }
    setEditando(null);
  };

  // ── Grupos y permisos por contenido ───────────────────────────────────────
  const grupos = gruposCfg?.grupos || [];
  const permisos = gruposCfg?.permisos || {};
  const upd = (fn) => setGruposCfg(c => fn({ grupos: c?.grupos || [], permisos: c?.permisos || {} }));
  const crearGrupo = () => {
    const n = nuevoGrupo.trim();
    if (!n) return;
    if (grupos.some(g => g.nombre.toLowerCase() === n.toLowerCase())) { setError("Ya existe un grupo con ese nombre."); return; }
    upd(c => ({ ...c, grupos: [...c.grupos, { id: "g" + Date.now().toString(36), nombre: n }] }));
    setNuevoGrupo(""); setError("");
  };
  const renombrarGrupo = (g) => {
    const n = (window.prompt("Nuevo nombre del grupo", g.nombre) || "").trim();
    if (!n || n === g.nombre) return;
    if (grupos.some(x => x.id !== g.id && x.nombre.toLowerCase() === n.toLowerCase())) { setError("Ya existe un grupo con ese nombre."); return; }
    upd(c => ({ ...c, grupos: c.grupos.map(x => x.id === g.id ? { ...x, nombre: n } : x) })); setError("");
  };
  const eliminarGrupo = (g) => {
    if (!window.confirm(`¿Eliminar el grupo "${g.nombre}"?\n\nLos contenidos que solo este grupo podía ver quedarán visibles para todos.`)) return;
    upd(c => {
      const p = {};
      Object.entries(c.permisos).forEach(([k, v]) => { const nv = v.filter(i => i !== g.id); if (nv.length) p[k] = nv; });
      return { grupos: c.grupos.filter(x => x.id !== g.id), permisos: p };
    });
  };
  const alternarPermiso = (itemId, gid) => upd(c => {
    const cur = c.permisos[itemId] || [];
    const nv = cur.includes(gid) ? cur.filter(i => i !== gid) : [...cur, gid];
    const p = { ...c.permisos };
    if (nv.length) p[itemId] = nv; else delete p[itemId];
    return { ...c, permisos: p };
  });
  const nombresGrupos = (a) => (a.grupos || []).map(id => grupos.find(g => g.id === id)?.nombre).filter(Boolean).join(", ");
  const chip = (on) => ({
    padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer",
    border: `1px solid ${on ? PALETTE.accent : PALETTE.border}`,
    background: on ? PALETTE.accent : "transparent", color: on ? "white" : PALETTE.muted,
  });

  const pendientes = accesos.filter(a => a.estado === "pendiente");
  const otros = accesos.filter(a => a.estado !== "pendiente");
  const alumnosOrd = [...alumnos].sort((a, b) => (a.apellidos || "").localeCompare(b.apellidos || "", "es"));
  const nombreAlumno = (id) => { const a = alumnos.find(x => x.id === id); return a ? `${a.apellidos || ""} ${a.nombres || ""}`.trim() : null; };
  const fecha = (f) => { try { return new Date(f).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" }); } catch { return ""; } };

  const hace = (f) => {
    if (!f) return "";
    const m = Math.round((Date.now() - new Date(f).getTime()) / 60000);
    if (isNaN(m)) return "";
    if (m < 2) return "recién";
    if (m < 60) return `hace ${m} min`;
    if (m < 1440) return `hace ${Math.round(m / 60)} h`;
    const d = Math.round(m / 1440);
    return `hace ${d} ${d === 1 ? "día" : "días"}`;
  };

  const Fila = ({ a, children }) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "14px 20px", borderBottom: `1px solid ${PALETTE.border}` }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: PALETTE.text, fontWeight: 700 }}>{a.nombre || a.email}</div>
        <div style={{ color: PALETTE.muted, fontSize: 12, wordBreak: "break-all" }}>{a.email}</div>
        <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 2 }}>
          Solicitó: {fecha(a.solicitado_en)}{a.alum_id && nombreAlumno(a.alum_id) ? ` · Alumno: ${nombreAlumno(a.alum_id)}` : a.alumno_externo ? ` · Alumno fuera del curso: ${a.alumno_externo}` : ""}{nombresGrupos(a) ? ` · Grupos: ${nombresGrupos(a)}` : ""}
        </div>
        <div style={{ color: a.ultima_conexion ? PALETTE.muted : "#64748b", fontSize: 11, marginTop: 2 }}>
          🕒 Última conexión: {a.ultima_conexion ? `${fecha(a.ultima_conexion)} (${hace(a.ultima_conexion)})` : "sin registro aún"}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{children}</div>
    </div>
  );

  const caja = { background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden", marginBottom: 28 };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Usuarios</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Btn variant={tabU === "solicitudes" ? "primary" : "ghost"} small onClick={() => setTabU("solicitudes")}>Solicitudes{pendientes.length ? ` (${pendientes.length})` : ""}</Btn>
          <Btn variant={tabU === "accesos" ? "primary" : "ghost"} small onClick={() => setTabU("accesos")}>Accesos ({otros.length})</Btn>
          <Btn variant={tabU === "grupos" ? "primary" : "ghost"} small onClick={() => setTabU("grupos")}>Grupos y contenidos</Btn>
          <Btn variant={tabU === "secciones" ? "primary" : "ghost"} small onClick={() => setTabU("secciones")}>Secciones visibles</Btn>
        </div>
      </div>

      {error && <div style={{ color: PALETTE.red, fontSize: 13, marginBottom: 12 }}>{error}</div>}

      {editando && (
        <Modal title={editando.aprobando ? "Aprobar acceso" : "Editar acceso"} onClose={() => setEditando(null)}>
          <div style={{ color: PALETTE.text, fontWeight: 700 }}>{editando.nombre || editando.email}</div>
          <div style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 16 }}>{editando.email}</div>
          <Field label="Rol">
            <Select value={editando.rol} onChange={e => setEditando(x => ({ ...x, rol: e.target.value }))}>
              {Object.entries(ROL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          {["alumno", "viewer", "directivo"].includes(editando.rol) && (
            <Field label={editando.rol === "directivo" ? "Alumno asociado (opcional · si tiene un hijo/a en el curso)" : "Alumno asociado (opcional)"}>
              <Select value={editando.alum_id || ""} onChange={e => setEditando(x => ({ ...x, alum_id: e.target.value }))}>
                <option value="">— Sin alumno asociado —</option>
                <optgroup label="Del curso">
                  {alumnosOrd.filter(a => !a.externo).map(a => <option key={a.id} value={a.id}>{a.apellidos} {a.nombres}</option>)}
                </optgroup>
                {alumnosOrd.some(a => a.externo) && (
                  <optgroup label="Otros cursos / hermanos">
                    {alumnosOrd.filter(a => a.externo).map(a => <option key={a.id} value={a.id}>{a.apellidos} {a.nombres}{a.cursoExterno ? ` (${a.cursoExterno})` : ""}</option>)}
                  </optgroup>
                )}
              </Select>
            </Field>
          )}
          {["alumno", "viewer", "directivo"].includes(editando.rol) && !editando.alum_id && (
            <Field label="Alumno fuera del curso (opcional · nombre de su hijo/a si no es del 3° C)">
              <Input value={editando.alumno_externo || ""} onChange={e => setEditando(x => ({ ...x, alumno_externo: e.target.value }))} placeholder="Ej.: Sofía Pérez (5° B)" />
            </Field>
          )}
          {grupos.length > 0 && editando.rol !== "admin" && (
            <Field label={editando.rol === "directivo" ? "Grupos (opcional · si no marca ninguno, ve todo)" : "Grupos (definen qué ramos y actividades ve)"}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {grupos.map(g => {
                  const on = (editando.grupos || []).includes(g.id);
                  return (
                    <button key={g.id} type="button" style={chip(on)}
                      onClick={() => setEditando(x => ({ ...x, grupos: on ? (x.grupos || []).filter(i => i !== g.id) : [...(x.grupos || []), g.id] }))}>
                      {on ? "✓ " : ""}{g.nombre}
                    </button>
                  );
                })}
              </div>
            </Field>
          )}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setEditando(null)}>Cancelar</Btn>
            <Btn onClick={guardarEdicion}>{guardando ? "Guardando..." : editando.aprobando ? "Aprobar" : "Guardar"}</Btn>
          </div>
        </Modal>
      )}

      {tabU === "solicitudes" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, margin: 0 }}>Solicitudes pendientes</h3>
            <Btn small variant="ghost" onClick={cargar}>↻ Actualizar</Btn>
          </div>
          <div style={caja}>
            {cargando && <div style={{ padding: 20, color: PALETTE.muted, fontSize: 13 }}>Cargando...</div>}
            {!cargando && pendientes.length === 0 && <div style={{ padding: 20, color: PALETTE.muted, fontSize: 13 }}>No hay solicitudes pendientes.</div>}
            {pendientes.map(a => (
              <Fila key={a.email} a={a}>
                <Btn small onClick={() => setEditando({ email: a.email, nombre: a.nombre, rol: "viewer", alum_id: "", alumno_externo: "", grupos: [], aprobando: true })}>Aprobar</Btn>
                <Btn small variant="ghost" onClick={() => resolver(a.email, "rechazado")}>Rechazar</Btn>
              </Fila>
            ))}
          </div>
        </div>
      )}

      {tabU === "accesos" && (
        <div>
          <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>Personas con solicitud resuelta</h3>
          <div style={caja}>
            {!cargando && otros.length === 0 && <div style={{ padding: 20, color: PALETTE.muted, fontSize: 13 }}>Aún no hay accesos.</div>}
            {otros.map(a => {
              const yo = a.email === (miEmail || "").toLowerCase();
              return (
                <Fila key={a.email} a={a}>
                  <Badge text={ROL_LABEL[a.rol] || a.rol} color={ROL_COLOR[a.rol] || PALETTE.muted} />
                  <Badge text={a.estado} color={ESTADO_COLOR[a.estado] || PALETTE.muted} />
                  {yo ? <span style={{ color: PALETTE.muted, fontSize: 12 }}>Tú</span> : (
                    <>
                      {a.estado === "aprobado" && <Btn small variant="ghost" onClick={() => setEditando({ email: a.email, nombre: a.nombre, rol: a.rol, alum_id: a.alum_id || "", alumno_externo: a.alumno_externo || "", grupos: a.grupos || [] })}>Editar</Btn>}
                      {a.estado === "aprobado"
                        ? <Btn small variant="ghost" onClick={() => resolver(a.email, "bloqueado")}>🔒 Bloquear</Btn>
                        : <Btn small onClick={() => setEditando({ email: a.email, nombre: a.nombre, rol: a.rol, alum_id: a.alum_id || "", alumno_externo: a.alumno_externo || "", grupos: a.grupos || [], aprobando: true })}>Reactivar</Btn>}
                    </>
                  )}
                </Fila>
              );
            })}
          </div>
        </div>
      )}

      {tabU === "grupos" && (
        <div>
          <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Grupos de usuarios</h3>
          <p style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 16 }}>Crea grupos (ej. "Reforzamiento", "Grupo A") y asígnalos a cada persona desde Accesos → Editar.</p>
          <div style={caja}>
            {grupos.length === 0 && <div style={{ padding: 20, color: PALETTE.muted, fontSize: 13 }}>Aún no hay grupos.</div>}
            {grupos.map(g => {
              const n = accesos.filter(a => a.estado === "aprobado" && (a.grupos || []).includes(g.id)).length;
              return (
                <div key={g.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 20px", borderBottom: `1px solid ${PALETTE.border}` }}>
                  <div>
                    <span style={{ color: PALETTE.text, fontWeight: 700 }}>{g.nombre}</span>
                    <span style={{ color: PALETTE.muted, fontSize: 12, marginLeft: 10 }}>{n} {n === 1 ? "persona" : "personas"}</span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <Btn small variant="ghost" onClick={() => renombrarGrupo(g)}>Renombrar</Btn>
                    <Btn small variant="ghost" onClick={() => eliminarGrupo(g)}>Eliminar</Btn>
                  </div>
                </div>
              );
            })}
            <div style={{ display: "flex", gap: 10, padding: "12px 20px", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <Input value={nuevoGrupo} placeholder="Nombre del nuevo grupo" onChange={e => setNuevoGrupo(e.target.value)} onKeyDown={e => { if (e.key === "Enter") crearGrupo(); }} />
              </div>
              <Btn small onClick={crearGrupo}>+ Crear grupo</Btn>
            </div>
          </div>

          <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Contenidos de ¡Aprendo!</h3>
          <p style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 16 }}>
            Marca qué grupos pueden ver cada ramo o actividad. Sin ningún grupo marcado, lo ven todos. Un ramo restringido oculta también sus actividades. Los administradores y directivos siempre ven todo.
          </p>
          {grupos.length === 0 ? (
            <div style={{ ...caja, padding: 20, color: PALETTE.muted, fontSize: 13 }}>Crea al menos un grupo para configurar los contenidos.</div>
          ) : (
            <div style={caja}>
              {CATALOGO.map(asig => (
                <div key={asig.id}>
                  {[{ ...asig, nivel: 0 }, ...asig.actividades.map(a => ({ ...a, nivel: 1 }))].map(item => {
                    const sel = permisos[item.id] || [];
                    return (
                      <div key={item.id} style={{ padding: "12px 20px", paddingLeft: item.nivel ? 44 : 20, borderBottom: `1px solid ${PALETTE.border}`, background: item.nivel ? "transparent" : PALETTE.bg }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                          <span style={{ color: PALETTE.text, fontWeight: item.nivel ? 500 : 700, fontSize: item.nivel ? 13 : 14 }}>{item.emoji ? item.emoji + " " : ""}{item.label}</span>
                          <span style={{ color: sel.length ? PALETTE.orange : PALETTE.green, fontSize: 11, fontWeight: 600 }}>{sel.length ? "Solo los grupos marcados" : "Visible para todos"}</span>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          {grupos.map(g => (
                            <button key={g.id} type="button" style={chip(sel.includes(g.id))} onClick={() => alternarPermiso(item.id, g.id)}>
                              {sel.includes(g.id) ? "✓ " : ""}{g.nombre}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tabU === "secciones" && (() => {
        const filas = NAV_ITEMS.filter(n => n.id !== "usuarios");
        const dirOn = (id) => visibility.directivo?.[id] ?? DIRECTIVO_POR_DEFECTO[id] ?? false;
        const Interruptor = ({ on, onClick }) => (
          <button onClick={onClick} style={{ width: 44, height: 24, borderRadius: 12, background: on ? PALETTE.accent : PALETTE.border, border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s" }}>
            <span style={{ position: "absolute", top: 3, left: on ? 23 : 3, width: 18, height: 18, borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
          </button>
        );
        const Fijo = ({ texto }) => <span style={{ color: PALETTE.muted, fontSize: 11 }}>{texto}</span>;
        return (
          <div>
            <h3 style={{ color: PALETTE.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Secciones visibles por perfil</h3>
            <p style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 16 }}>Elige qué secciones del menú ve cada perfil. Los administradores ven todo; Alumno solo ve ¡Aprendo! y Colaboraciones solo su sección. Solo administradores pueden editar datos: los demás perfiles ven y descargan en modo lectura.</p>
            <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 90px", gap: 8, padding: "10px 20px", borderBottom: `1px solid ${PALETTE.border}`, color: PALETTE.muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>
                <span>Sección</span><span style={{ textAlign: "center" }}>Solo vista</span><span style={{ textAlign: "center" }}>Directivo</span>
              </div>
              {filas.map((item, i) => {
                const vVisible = visibility[item.id] ?? true;
                const vFijo = item.id === "presupuestos" || item.id === "archivos" ? "No aplica" : item.id === "tipos" ? "No aplica" : item.id === "aprendo" ? "Siempre" : null;
                return (
                  <div key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr 90px 90px", gap: 8, alignItems: "center", padding: "12px 20px", borderBottom: i < filas.length - 1 ? `1px solid ${PALETTE.border}` : "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <Icon name={item.icon} size={16} color={PALETTE.muted} />
                      <span style={{ color: PALETTE.text, fontSize: 14 }}>{item.label}</span>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      {vFijo ? <Fijo texto={vFijo} /> : <Interruptor on={vVisible} onClick={() => setVisibility(v => ({ ...v, [item.id]: !vVisible }))} />}
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <Interruptor on={dirOn(item.id)} onClick={() => setVisibility(v => ({ ...v, directivo: { ...(v.directivo || {}), [item.id]: !dirOn(item.id) } }))} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

// ── Main App ──────────────────────────────────────────────────────────────────
// ── ¡Aprendo! — Cuadrículas ─────────────────────────────────────────────────
const EMOJIS = ["🌟","🐱","🚀","🌈","🐸","🦋","🍎","⚽","🎈","🐶","🌺","🎵","🦄","🍦","🐠","🎯","🌙","🦁","🍕","🐢"];
const COLS = ["A","B","C","D","E","F","G","H","I","J"];
const ROWS = [1,2,3,4,5,6,7,8,9,10];


// ── Colaboraciones ───────────────────────────────────────────────────────────
const Colaboraciones = ({ alumnos, colaboraciones, setColaboraciones, isAdmin }) => {
  const [filterAct, setFilterAct] = useState("69d065cd05f1350df287494c");
  const [editId, setEditId] = useState(null);
  const [newInsumo, setNewInsumo] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ alumId: "", cuota: 5000, notas: "" });

  const actividades = [...new Set(colaboraciones.map(c => c.actividadId))].map(id => ({
    id, nombre: colaboraciones.find(c => c.actividadId === id)?.actividadNombre || id
  }));

  const filtered = colaboraciones.filter(c => !filterAct || c.actividadId === filterAct)
    .sort((a,b) => a.nombre.localeCompare(b.nombre,"es"));

  const totalCuota = filtered.filter(c => c.cuotaPagada).length;
  const totalInsumos = filtered.reduce((s,c) => s + c.insumos.length, 0);
  const entregados = filtered.reduce((s,c) => s + c.insumos.filter(i => i.entregado).length, 0);
  const totalValor = filtered.reduce((s,c) => s + c.insumos.reduce((ss,i) => ss + (i.valor||0), 0), 0);
  const pagadoValor = filtered.reduce((s,c) => s + (c.cuotaPagada ? c.cuota : 0) + c.insumos.filter(i=>i.entregado).reduce((ss,i)=>ss+(i.valor||0),0),0);

  const toggleCuota = (id) => {
    if (!isAdmin) return;
    setColaboraciones(prev => prev.map(c => c.id === id ? {...c, cuotaPagada: !c.cuotaPagada} : c));
  };
  const toggleInsumo = (colId, insId) => {
    if (!isAdmin) return;
    setColaboraciones(prev => prev.map(c => c.id === colId ? {...c, insumos: c.insumos.map(i => i.id === insId ? {...i, entregado: !i.entregado} : i)} : c));
  };
  const updateInsumoValor = (colId, insId, valor) => {
    setColaboraciones(prev => prev.map(c => c.id === colId ? {...c, insumos: c.insumos.map(i => i.id === insId ? {...i, valor: parseInt(valor)||0} : i)} : c));
  };
  const addInsumo = (colId) => {
    if (!newInsumo.trim()) return;
    setColaboraciones(prev => prev.map(c => c.id === colId ? {...c, insumos: [...c.insumos, {id:"ins_"+Date.now(), descripcion:newInsumo.trim(), valor:0, entregado:false}]} : c));
    setNewInsumo("");
  };
  const removeInsumo = (colId, insId) => {
    setColaboraciones(prev => prev.map(c => c.id === colId ? {...c, insumos: c.insumos.filter(i => i.id !== insId)} : c));
  };
  const addColaborador = () => {
    if (!addForm.alumId) return;
    const al = alumnos.find(a => a.id === addForm.alumId);
    const nombre = al ? [al.nombres, al.apellidos].filter(Boolean).join(" ") : "Alumno";
    setColaboraciones(prev => [...prev, {
      id: "col_"+Date.now(), actividadId: filterAct,
      actividadNombre: actividades.find(a=>a.id===filterAct)?.nombre||"",
      alumId: addForm.alumId, nombre, cuota: addForm.cuota,
      cuotaPagada: false, insumos: [], notas: addForm.notas
    }]);
    setShowAdd(false); setAddForm({ alumId: "", cuota: 5000, notas: "" });
  };
  const deleteColab = (id) => { if (window.confirm("¿Eliminar colaborador?")) setColaboraciones(prev => prev.filter(c => c.id !== id)); };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Colaboraciones</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Select value={filterAct} onChange={e => setFilterAct(e.target.value)} style={{ flex: "1 1 200px" }}>
            <option value="">Todas las actividades</option>
            {actividades.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </Select>
          {isAdmin && <Btn small onClick={() => setShowAdd(s=>!s)}><Icon name="plus" size={13} />Agregar</Btn>}
        </div>
      </div>

      {/* Resumen */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 20 }}>
        {[
          { label: "Cuotas pagadas", value: `${totalCuota}/${filtered.length}`, color: PALETTE.green, sub: `$${(totalCuota*5000).toLocaleString("es-CL")}` },
          { label: "Insumos entregados", value: `${entregados}/${totalInsumos}`, color: PALETTE.accent, sub: totalInsumos>0?`${Math.round(entregados/totalInsumos*100)}%`:"—" },
          { label: "Colaboradores", value: filtered.length, color: PALETTE.purple, sub: `${filtered.length} comprometidos` },
          { label: "Total cuotas pendientes", value: `$${((filtered.length-totalCuota)*5000).toLocaleString("es-CL")}`, color: PALETTE.orange, sub: `${filtered.length-totalCuota} pendientes` },
        ].map(s => (
          <div key={s.label} style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 16 }}>
            <div style={{ color: PALETTE.muted, fontSize: 11, marginBottom: 6 }}>{s.label}</div>
            <div style={{ color: s.color, fontSize: 22, fontWeight: 800 }}>{s.value}</div>
            <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 2 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Formulario agregar */}
      {showAdd && isAdmin && (
        <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 20, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, color: PALETTE.text, marginBottom: 12 }}>Agregar colaborador</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
            <Field label="Alumno">
              <Select value={addForm.alumId} onChange={e => setAddForm(f=>({...f, alumId:e.target.value}))}>
                <option value="">Seleccionar...</option>
                {[...alumnos].sort((a,b)=>(a.nombres||"").localeCompare(b.nombres||"","es")).map(al => (
                  <option key={al.id} value={al.id}>{[al.nombres,al.apellidos].filter(Boolean).join(" ")||al.nombre}</option>
                ))}
              </Select>
            </Field>
            <Field label="Cuota ($)"><Input type="number" value={addForm.cuota} onChange={e=>setAddForm(f=>({...f,cuota:parseInt(e.target.value)||0}))} /></Field>
            <Field label="Notas"><Input value={addForm.notas} onChange={e=>setAddForm(f=>({...f,notas:e.target.value}))} placeholder="Opcional..." /></Field>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <Btn variant="ghost" small onClick={() => setShowAdd(false)}>Cancelar</Btn>
            <Btn small onClick={addColaborador}>Guardar</Btn>
          </div>
        </div>
      )}

      {/* Lista */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filtered.map(col => {
          const isEditing = editId === col.id;
          const pendientes = col.insumos.filter(i => !i.entregado).length;
          return (
            <div key={col.id} style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
              {/* Header */}
              <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 20px", borderBottom: col.insumos.length > 0 ? `1px solid ${PALETTE.border}` : "none", flexWrap: "wrap" }}>
                {/* Nombre */}
                <div style={{ flex: 1, minWidth: 150 }}>
                  <span style={{ color: PALETTE.text, fontWeight: 700, fontSize: 14 }}>{col.nombre}</span>
                  {col.notas && <span style={{ color: PALETTE.muted, fontSize: 12, marginLeft: 8 }}>{col.notas}</span>}
                </div>
                {/* Cuota */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ color: PALETTE.muted, fontSize: 12 }}>Cuota $5.000:</span>
                  <button onClick={() => toggleCuota(col.id)} style={{
                    background: col.cuotaPagada ? PALETTE.green+"22" : PALETTE.red+"22",
                    border: `2px solid ${col.cuotaPagada ? PALETTE.green : PALETTE.red}`,
                    borderRadius: 20, padding: "3px 12px", cursor: isAdmin ? "pointer" : "default",
                    color: col.cuotaPagada ? PALETTE.green : PALETTE.red, fontSize: 12, fontWeight: 700
                  }}>
                    {col.cuotaPagada ? "✓ Pagada" : "✗ Pendiente"}
                  </button>
                </div>
                {/* Estado insumos */}
                {col.insumos.length > 0 && (
                  <Badge text={pendientes === 0 ? "Todo entregado" : `${pendientes} pendiente${pendientes>1?"s":""}`}
                    color={pendientes === 0 ? PALETTE.green : PALETTE.orange} />
                )}
                {isAdmin && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => setEditId(isEditing ? null : col.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="edit" size={14} /></button>
                    <button onClick={() => deleteColab(col.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={14} /></button>
                  </div>
                )}
              </div>
              {/* Insumos */}
              {col.insumos.length > 0 && (
                <div style={{ padding: "10px 20px" }}>
                  {col.insumos.map(ins => (
                    <div key={ins.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderBottom: `1px solid ${PALETTE.border}22` }}>
                      <button onClick={() => toggleInsumo(col.id, ins.id)} style={{
                        width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
                        background: ins.entregado ? PALETTE.green+"22" : PALETTE.red+"11",
                        border: `2px solid ${ins.entregado ? PALETTE.green : PALETTE.red}`,
                        cursor: isAdmin ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center"
                      }}>
                        <Icon name={ins.entregado ? "check" : "x"} size={11} color={ins.entregado ? PALETTE.green : PALETTE.red} />
                      </button>
                      <span style={{ color: ins.entregado ? PALETTE.muted : PALETTE.text, fontSize: 13, flex: 1, textDecoration: ins.entregado ? "line-through" : "none" }}>{ins.descripcion}</span>
                      {isEditing && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ color: PALETTE.muted, fontSize: 11 }}>$</span>
                          <input type="number" value={ins.valor||""} onChange={e => updateInsumoValor(col.id, ins.id, e.target.value)}
                            placeholder="0" style={{ width: 70, background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 6, padding: "3px 6px", color: PALETTE.text, fontSize: 12, outline: "none" }} />
                          <button onClick={() => removeInsumo(col.id, ins.id)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.red }}><Icon name="trash" size={12} /></button>
                        </div>
                      )}
                      {!isEditing && ins.valor > 0 && <span style={{ color: PALETTE.muted, fontSize: 11 }}>${ins.valor.toLocaleString("es-CL")}</span>}
                    </div>
                  ))}
                  {isEditing && isAdmin && (
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <Input value={newInsumo} onChange={e => setNewInsumo(e.target.value)} placeholder="Agregar insumo..." onKeyDown={e => { if(e.key==="Enter"){e.preventDefault();addInsumo(col.id);}}} style={{ fontSize: 12 }} />
                      <Btn variant="ghost" small onClick={() => addInsumo(col.id)}>+ Agregar</Btn>
                    </div>
                  )}
                </div>
              )}
              {isEditing && isAdmin && col.insumos.length === 0 && (
                <div style={{ padding: "10px 20px", display: "flex", gap: 8 }}>
                  <Input value={newInsumo} onChange={e => setNewInsumo(e.target.value)} placeholder="Agregar insumo..." onKeyDown={e => { if(e.key==="Enter"){e.preventDefault();addInsumo(col.id);}}} style={{ fontSize: 12 }} />
                  <Btn variant="ghost" small onClick={() => addInsumo(col.id)}>+ Agregar</Btn>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── Calcular créditos por alumno ─────────────────────────────────────────────
const calcCreditos = (alumId, actividades, participacion, creditosManuales) => {
  let total = 0;
  const detalle = [];
  // Actividades con créditos
  (actividades||[]).forEach(act => {
    if (!act.acumulaCreditos || !act.valorCredito) return;
    const cantidad = participacion[act.id]?.[alumId]?.cantidad || 0;
    if (cantidad > 0) {
      const cred = cantidad * act.valorCredito;
      total += cred;
      detalle.push({ fuente: `${act.nombre} (${cantidad} ${act.labelCredito||"u"} × $${act.valorCredito.toLocaleString("es-CL")})`, creditos: cred, tipo: "actividad" });
    }
  });
  // Manuales
  (creditosManuales?.[alumId] || []).forEach(m => {
    total += m.creditos;
    detalle.push({ fuente: m.descripcion, creditos: m.creditos, tipo: "manual", fecha: m.fecha });
  });
  return { total, detalle };
};

// ── Manual Credit Form ────────────────────────────────────────────────────────
const ManualCreditForm = ({ alumId, creditosManuales, setCreditosManuales }) => {
  const [desc, setDesc] = useState("");
  const [val, setVal] = useState(1000);
  const add = () => {
    if (!desc.trim()) return;
    setCreditosManuales(prev => ({ ...prev, [alumId]: [...(prev[alumId]||[]), { descripcion: desc.trim(), creditos: val, fecha: new Date().toISOString().substring(0,10) }] }));
    setDesc(""); setVal(1000);
  };
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
      <Input value={desc} onChange={e=>setDesc(e.target.value)} placeholder="Descripción..." style={{ flex: 2, fontSize: 11 }} onKeyDown={e=>e.key==="Enter"&&add()} />
      <Input type="number" value={val} onChange={e=>setVal(parseInt(e.target.value)||0)} style={{ flex: 0.7, fontSize: 11 }} />
      <Btn small onClick={add}>+ Agregar</Btn>
    </div>
  );
};

// ID para mostrar/exportar: a1 → A01, a15 → A15 (el id interno en la base no cambia)
const idVisible = id => { const m = /^([ae])(\d{1,3})$/i.exec(String(id||"")); return m ? m[1].toUpperCase() + m[2].padStart(2,"0") : (id||""); };

// ── RUT: limpiar, validar (módulo 11) y formatear ────────────────────────────
const rutLimpio = v => String(v||"").replace(/[^0-9kK]/g,"").toUpperCase();
const rutValido = v => {
  const r = rutLimpio(v); if (r.length < 7) return false;
  const cuerpo = r.slice(0,-1), dv = r.slice(-1);
  let suma = 0, mul = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) { suma += Number(cuerpo[i]) * mul; mul = mul === 7 ? 2 : mul + 1; }
  const res = 11 - (suma % 11);
  return dv === (res === 11 ? "0" : res === 10 ? "K" : String(res));
};
// Guardar: sin puntos y con guion (00000000-0). Mostrar: con puntos (00.000.000-0).
const rutGuardar = v => { const r = rutLimpio(v); return r.length < 2 ? String(v||"").trim() : r.slice(0,-1) + "-" + r.slice(-1); };
const rutFormato = v => {
  const r = rutLimpio(v); if (r.length < 2) return String(v||"").trim();
  return r.slice(0,-1).replace(/\B(?=(\d{3})+(?!\d))/g,".") + "-" + r.slice(-1);
};

const rutMostrar = rutFormato;

// ¿El RUT del suplente es igual al del titular? (dato mal copiado)
const rutRepetido = (rut1, rut2) => { const x = rutLimpio(rut1); return !!x && x === rutLimpio(rut2); };

// Celda editable: guarda al salir del campo (blur) o con Enter
const CeldaEdit = ({ value, onSave, readOnly, rut, upper, placeholder, repetido }) => {
  const ver = x => rut ? rutMostrar(x) : (x || "");
  const [v, setV] = useState(ver(value));
  useEffect(() => { setV(ver(value)); }, [value]);
  const vacio = !String(value||"").trim();
  const malo = rut && !vacio && !rutValido(value);
  const borde = malo || repetido ? PALETTE.red || "#ef4444" : vacio ? "#f59e0b" : PALETTE.border;
  if (readOnly) return <span title={repetido ? "Igual al RUT del titular" : undefined} style={{ fontSize: 12, color: repetido ? "#ef4444" : vacio ? "#f59e0b" : PALETTE.text }}>{ver(value) || "—"}</span>;
  const commit = () => {
    let n = v.trim();
    if (upper) n = n.toUpperCase();
    if (rut && n) n = rutGuardar(n);
    if (n !== (value || "")) onSave(n);
    setV(ver(n));
  };
  return (
    <input value={v} placeholder={placeholder || ""}
      onChange={e => setV(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
      title={repetido ? "Igual al RUT del titular: corrígelo o déjalo vacío" : undefined}
      style={{ width: "100%", boxSizing: "border-box", background: PALETTE.bg, color: PALETTE.text, fontSize: 12, padding: "6px 8px",
               border: `1px solid ${borde}`, borderRadius: 6, outline: "none" }} />
  );
};

// Selector de sexo (M / F / sin indicar)
const SexoSel = ({ value, onSave, readOnly }) => {
  const vacio = !value;
  const txt = value === "M" ? "Masculino" : value === "F" ? "Femenino" : "—";
  if (readOnly) return <span style={{ fontSize: 12, color: vacio ? "#f59e0b" : PALETTE.text }}>{txt}</span>;
  return (
    <select value={value || ""} onChange={e => onSave(e.target.value)}
      style={{ width: "100%", boxSizing: "border-box", background: PALETTE.bg, color: PALETTE.text, fontSize: 12, padding: "6px 6px",
               border: `1px solid ${vacio ? "#f59e0b" : PALETTE.border}`, borderRadius: 6, outline: "none" }}>
      <option value="">— elegir —</option><option value="M">Masculino</option><option value="F">Femenino</option>
    </select>
  );
};

// ── Vista "Datos pendientes" (apoderados y suplentes) ────────────────────────
const DatosPendientes = ({ alumnos, setAlumnos, puedeEditar, estrecho }) => {
  const [soloPend, setSoloPend] = useState(true);
  const [q, setQ] = useState("");
  const num = id => { const m = /(\d+)/.exec(String(id)); return m ? Number(m[1]) : 0; };
  const nombreAl = a => [a.nombres, a.nombre2, a.apellidos, a.apellido2].filter(Boolean).join(" ") || a.nombre || "";
  const t1 = a => a.apod1_nombre || a.apoderado || "";
  const t2 = a => a.apod2_nombre || a.apoderado2 || "";
  // Pendiente: falta apoderado, falta su RUT, o hay suplente sin RUT
  const faltas = a => {
    const f = [];
    if (!t1(a).trim()) f.push("Apoderado");
    if (!rutLimpio(a.apod1_rut)) f.push("RUT apoderado");
    if (!a.apod1_sexo) f.push("Sexo apoderado");
    if (t2(a).trim() && !rutLimpio(a.apod2_rut)) f.push("RUT suplente");
    if (t2(a).trim() && rutRepetido(a.apod1_rut, a.apod2_rut)) f.push("RUT suplente repetido");
    if (t2(a).trim() && !a.apod2_sexo) f.push("Sexo suplente");
    return f;
  };
  const todos = [...alumnos].sort((a,b) => num(a.id) - num(b.id) || String(a.id).localeCompare(String(b.id)));
  const conSupl = todos.filter(a => t2(a).trim());
  const rut1ok = todos.filter(a => rutLimpio(a.apod1_rut)).length;
  const rut2ok = conSupl.filter(a => rutLimpio(a.apod2_rut)).length;
  const repes = conSupl.filter(a => rutRepetido(a.apod1_rut, a.apod2_rut)).length;
  const pend = todos.filter(a => faltas(a).length > 0).length;
  const ql = q.trim().toLowerCase();
  const filas = todos.filter(a => (!soloPend || faltas(a).length > 0) &&
    (!ql || (nombreAl(a) + " " + t1(a) + " " + t2(a) + " " + idVisible(a.id)).toLowerCase().includes(ql)));
  const upd = (id, patch) => setAlumnos(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a));
  const chip = (on) => ({ cursor: "pointer", fontSize: 12, padding: "5px 12px", borderRadius: 999, border: `1px solid ${on ? PALETTE.accent : PALETTE.border}`,
    background: on ? PALETTE.accent + "22" : "transparent", color: on ? PALETTE.accent : PALETTE.muted, fontWeight: 600 });
  return (
    <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 12, fontSize: 12, color: PALETTE.muted }}>
        <span><b style={{ color: PALETTE.text }}>{pend}</b> de {todos.length} alumnos con datos pendientes</span>
        <span>RUT apoderado: <b style={{ color: PALETTE.text }}>{rut1ok}/{todos.length}</b></span>
        <span>RUT suplente: <b style={{ color: PALETTE.text }}>{rut2ok}/{conSupl.length}</b></span>
        {repes > 0 && <span style={{ color: "#ef4444" }}>⚠ {repes} suplente{repes === 1 ? "" : "s"} con el mismo RUT que el titular</span>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <button onClick={() => setSoloPend(true)} style={chip(soloPend)}>Solo pendientes</button>
        <button onClick={() => setSoloPend(false)} style={chip(!soloPend)}>Todos</button>
        <div style={{ flex: 1, minWidth: 160 }}><Input placeholder="Buscar alumno o apoderado..." value={q} onChange={e => setQ(e.target.value)} style={{ fontSize: 12 }} /></div>
      </div>
      <div style={{ fontSize: 11, color: PALETTE.muted, marginBottom: 8 }}>
        {puedeEditar ? "Escribe directamente en las celdas; se guarda al salir del campo o con Enter. Los nombres se pasan a mayúsculas y el RUT se formatea solo." : "Vista de solo lectura."}
        {" "}Naranja = falta el dato · Rojo = RUT con dígito verificador inválido o RUT del suplente igual al del titular.
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: estrecho ? 1100 : 0, borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: "left", color: PALETTE.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: .5 }}>
              {["ID","Alumno","Apoderado","RUT apoderado","Sexo","Apoderado suplente","RUT suplente","Sexo"].map(h => <th key={h} style={{ padding: "6px 6px", borderBottom: `1px solid ${PALETTE.border}`, whiteSpace: "nowrap" }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {filas.map(a => (
              <tr key={a.id} style={{ borderBottom: `1px solid ${PALETTE.border}55` }}>
                <td style={{ padding: "5px 6px", color: PALETTE.muted, fontWeight: 700, whiteSpace: "nowrap" }}>{idVisible(a.id)}</td>
                <td style={{ padding: "5px 6px", color: PALETTE.text, minWidth: 150 }}>{nombreAl(a)}</td>
                <td style={{ padding: "4px 6px", minWidth: 190 }}><CeldaEdit upper readOnly={!puedeEditar} value={t1(a)} onSave={v => upd(a.id, { apod1_nombre: v, apoderado: v })} /></td>
                <td style={{ padding: "4px 6px", minWidth: 120 }}><CeldaEdit rut readOnly={!puedeEditar} value={a.apod1_rut} placeholder="12.345.678-9" onSave={v => upd(a.id, { apod1_rut: v })} /></td>
                <td style={{ padding: "4px 6px", minWidth: 110 }}><SexoSel readOnly={!puedeEditar} value={a.apod1_sexo} onSave={v => upd(a.id, { apod1_sexo: v })} /></td>
                <td style={{ padding: "4px 6px", minWidth: 190 }}><CeldaEdit upper readOnly={!puedeEditar} value={t2(a)} placeholder="(sin suplente)" onSave={v => upd(a.id, { apod2_nombre: v, apoderado2: v })} /></td>
                <td style={{ padding: "4px 6px", minWidth: 120 }}><CeldaEdit rut repetido={!!t2(a).trim() && rutRepetido(a.apod1_rut, a.apod2_rut)} readOnly={!puedeEditar || !t2(a).trim()} value={a.apod2_rut} placeholder="12.345.678-9" onSave={v => upd(a.id, { apod2_rut: v })} /></td>
                <td style={{ padding: "4px 6px", minWidth: 110 }}><SexoSel readOnly={!puedeEditar || !t2(a).trim()} value={a.apod2_sexo} onSave={v => upd(a.id, { apod2_sexo: v })} /></td>
              </tr>
            ))}
            {filas.length === 0 && <tr><td colSpan={8} style={{ padding: 20, textAlign: "center", color: PALETTE.muted }}>{soloPend ? "No hay datos pendientes 🎉" : "Sin resultados"}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── Fichas de Alumnos ─────────────────────────────────────────────────────────
const Fichas = ({ alumnos, setAlumnos, isAdmin, actividades, participacion, creditosManuales, setCreditosManuales, paseos, setPaseos }) => {
  const [selected, setSelected] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({});
  const [search, setSearch] = useState("");

  // Columnas exportables
  const ALL_COLS = [
    { id: "id",           label: "ID Alumno",           get: a => idVisible(a.id) },
    { id: "rut",          label: "RUT Alumno",           get: a => rutMostrar(a.rut) },
    { id: "nombre_completo", label: "Nombre Completo",  get: a => [a.nombres,a.nombre2,a.apellidos,a.apellido2].filter(Boolean).join(" ") },
    { id: "apellidos",    label: "Apellido Paterno",     get: a => a.apellidos||"" },
    { id: "apellido2",    label: "Apellido Materno",     get: a => a.apellido2||"" },
    { id: "nombres",      label: "Primer Nombre",        get: a => a.nombres||"" },
    { id: "nombre2",      label: "Segundo Nombre",       get: a => a.nombre2||"" },
    { id: "fechaNac",     label: "Fecha Nacimiento",     get: a => toDisplay(a.fechaNac)||"" },
    { id: "sexo",         label: "Sexo",                 get: a => a.sexo==="M"?"Masculino":"Femenino" },
    { id: "apod1_nombre", label: "Apod. titular Nombre",        get: a => a.apod1_nombre||a.apoderado||"" },
    { id: "apod1_rut",    label: "Apod. titular RUT",           get: a => rutMostrar(a.apod1_rut) },
    { id: "apod1_cel",    label: "Apod. titular Teléfono",      get: a => a.apod1_cel||a.telefono||"" },
    { id: "apod1_email",  label: "Apod. titular Email",         get: a => a.apod1_email||a.email||"" },
    { id: "apod1_fnac",   label: "Apod. titular F.Nacimiento",  get: a => toDisplay(a.apod1_fnac)||"" },
    { id: "apod1_sexo",   label: "Apod. titular Sexo",  get: a => a.apod1_sexo==="M"?"Masculino":a.apod1_sexo==="F"?"Femenino":"" },
    { id: "apod2_nombre", label: "Apod. suplente Nombre",        get: a => a.apod2_nombre||a.apoderado2||"" },
    { id: "apod2_rut",    label: "Apod. suplente RUT",           get: a => rutMostrar(a.apod2_rut) },
    { id: "apod2_cel",    label: "Apod. suplente Teléfono",      get: a => a.apod2_cel||"" },
    { id: "apod2_email",  label: "Apod. suplente Email",         get: a => a.apod2_email||"" },
    { id: "apod2_fnac",   label: "Apod. suplente F.Nacimiento",  get: a => toDisplay(a.apod2_fnac)||"" },
    { id: "apod2_sexo",   label: "Apod. suplente Sexo",  get: a => a.apod2_sexo==="M"?"Masculino":a.apod2_sexo==="F"?"Femenino":"" },
    { id: "grupo",        label: "Curso / tipo",         get: a => a.externo ? etiquetaExterno(a) + (a.vinculo ? " — " + a.vinculo : "") : "3° C" },
  ];
  const [selCols, setSelCols] = useState(new Set(["id","nombre_completo","apod1_nombre","apod2_nombre"]));
  const [showColPicker, setShowColPicker] = useState(false);
  const estrecho = typeof window !== "undefined" && window.innerWidth < 700; // celular
  const [vista, setVista] = useState("lista");
  const [sort1, setSort1] = useState("nombres");
  const [sort2, setSort2] = useState("apellidos");
  const [sort3, setSort3] = useState("");
  const [grupoF, setGrupoF] = useState("curso");   // curso | externos | todos
  const alumnosGrupo = alumnos.filter(a => grupoF === "todos" || (grupoF === "externos" ? a.externo : !a.externo));

  const toggleCol = (id) => setSelCols(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });
  const getVal = (al, colId) => { if (!colId) return ""; const col = ALL_COLS.find(c => c.id === colId); return col ? col.get(al) : ""; };

  const alumnosOrdenados = [...alumnosGrupo]
    .filter(a => {
      const q = search.toLowerCase();
      if (!q) return true;
      return (a.apellidos||"").toLowerCase().includes(q)
          || (a.apellido2||"").toLowerCase().includes(q)
          || (a.nombres||"").toLowerCase().includes(q)
          || (a.nombre2||"").toLowerCase().includes(q)
          || (a.nombre||"").toLowerCase().includes(q)
          || (a.apod1_nombre||a.apoderado||"").toLowerCase().includes(q)
          || (a.apod2_nombre||a.apoderado2||"").toLowerCase().includes(q);
    })
    .sort((a,b) => {
      const cmp = (x,y) => String(x||"").localeCompare(String(y||""),"es",{numeric:true});
      const v1 = cmp(getVal(a,sort1),getVal(b,sort1)); if (v1 !== 0) return v1;
      const v2 = cmp(getVal(a,sort2),getVal(b,sort2)); if (v2 !== 0) return v2;
      if (!sort3) return 0;
      return cmp(getVal(a,sort3),getVal(b,sort3));
    });

  const openEdit = (al) => {
    setForm({
      nombre: al.nombres||"", nombre2: al.nombre2||"",
      apellidos: al.apellidos||"", apellido2: al.apellido2||"",
      rut: al.rut||"", fechaNac: al.fechaNac||"", sexo: al.sexo||"M",
      apod1_nombre: al.apod1_nombre||al.apoderado||"",
      apod1_rut: al.apod1_rut||"", apod1_cel: al.apod1_cel||al.telefono||"",
      apod1_email: al.apod1_email||al.email||"", apod1_fnac: al.apod1_fnac||"", apod1_sexo: al.apod1_sexo||"",
      apod2_nombre: al.apod2_nombre||al.apoderado2||"",
      apod2_rut: al.apod2_rut||"", apod2_cel: al.apod2_cel||"",
      apod2_email: al.apod2_email||"", apod2_fnac: al.apod2_fnac||"", apod2_sexo: al.apod2_sexo||"",
      externo: !!al.externo, cursoExterno: al.cursoExterno||"", vinculo: al.vinculo||"",
    });
    setEditMode(true);
  };

  const save = () => {
    const nombreFull = [form.apellidos,form.apellido2,form.nombre,form.nombre2].filter(Boolean).join(" ").toUpperCase();
    setAlumnos(prev => prev.map(a => a.id === selected.id ? {
      ...a, nombres: form.nombre.toUpperCase(), nombre2: form.nombre2.toUpperCase(),
      apellidos: form.apellidos.toUpperCase(), apellido2: form.apellido2.toUpperCase(),
      nombre: nombreFull, rut: form.rut, fechaNac: form.fechaNac, sexo: form.sexo,
      externo: !!form.externo, cursoExterno: form.externo ? (form.cursoExterno||"") : "", vinculo: form.externo ? (form.vinculo||"") : "",
      apoderado: form.apod1_nombre, apoderado2: form.apod2_nombre,
      telefono: form.apod1_cel, email: form.apod1_email,
      apod1_nombre: form.apod1_nombre, apod1_rut: form.apod1_rut,
      apod1_cel: form.apod1_cel, apod1_email: form.apod1_email, apod1_fnac: form.apod1_fnac, apod1_sexo: form.apod1_sexo,
      apod2_nombre: form.apod2_nombre, apod2_rut: form.apod2_rut,
      apod2_cel: form.apod2_cel, apod2_email: form.apod2_email, apod2_fnac: form.apod2_fnac, apod2_sexo: form.apod2_sexo,
    } : a));
    setSelected(prev => ({ ...prev, ...form, nombre: nombreFull,
      nombres: form.nombre.toUpperCase(), apellidos: form.apellidos.toUpperCase() }));
    setEditMode(false);
  };

  // Export to CSV (works everywhere without extra libs)
  const exportExcel = () => {
    const cols = ALL_COLS.filter(c => selCols.has(c.id));
    const header = cols.map(c => c.label);
    const rows = alumnosOrdenados.map(al => cols.map(c => c.get(al)));
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    ws["!cols"] = header.map((h, i) => ({
      wch: Math.min(Math.max(h.length, ...rows.map(r => String(r[i]||"").length)) + 2, 40)
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Fichas");
    XLSX.writeFile(wb, "fichas_alumnos.xlsx");
  };

  const InfoRow = ({ label, value }) => value ? (
    <div style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: `1px solid ${PALETTE.border}22` }}>
      <span style={{ color: PALETTE.muted, fontSize: 12, minWidth: 150 }}>{label}</span>
      <span style={{ color: PALETTE.text, fontSize: 13 }}>{value}</span>
    </div>
  ) : null;

  const SecTitle = ({ t }) => (
    <div style={{ color: PALETTE.accent, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginTop: 18, marginBottom: 8 }}>{t}</div>
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ color: PALETTE.text, fontSize: 24, fontWeight: 800, margin: 0 }}>Fichas</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Btn variant={vista === "paseos" ? "primary" : "ghost"} small onClick={() => setVista(v => v === "paseos" ? "lista" : "paseos")}>
            {vista === "paseos" ? "← Volver a fichas" : "🚌 Paseos y listados"}
          </Btn>
          {vista !== "paseos" && (
          <Btn variant={vista === "pendientes" ? "primary" : "ghost"} small onClick={() => setVista(v => v === "pendientes" ? "lista" : "pendientes")}>
            {vista === "pendientes" ? "← Volver a fichas" : "Datos pendientes"}
          </Btn>
          )}
          {vista !== "paseos" && (
          <div style={{ position: "relative" }}>
            <Btn variant="ghost" small onClick={() => setShowColPicker(s => !s)}>
              <Icon name="tag" size={13} /> Columnas ({selCols.size})
            </Btn>
            {showColPicker && (
              <>
              {/* En celular: hoja fija abajo (no se sale de la pantalla); en computador: menú bajo el botón */}
              {estrecho && <div onClick={() => setShowColPicker(false)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 99 }} />}
              <div style={estrecho
                ? { position: "fixed", left: 12, right: 12, bottom: 12, background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 16, zIndex: 100, maxHeight: "75vh", overflowY: "auto", boxShadow: "0 8px 30px rgba(0,0,0,0.3)" }
                : { position: "absolute", right: 0, top: "110%", background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 12, padding: 16, zIndex: 100, minWidth: 260, maxHeight: 400, overflowY: "auto" }}>
                <div style={{ color: PALETTE.muted, fontSize: 11, fontWeight: 700, textTransform: "uppercase", marginBottom: 10 }}>Seleccionar columnas</div>
                {ALL_COLS.map(c => (
                  <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", cursor: "pointer" }}>
                    <input type="checkbox" checked={selCols.has(c.id)} onChange={() => toggleCol(c.id)} />
                    <span style={{ color: PALETTE.text, fontSize: 13 }}>{c.label}</span>
                  </label>
                ))}
                {estrecho && <div style={{ marginTop: 12 }}><Btn small onClick={() => setShowColPicker(false)}>Listo</Btn></div>}
              </div>
              </>
            )}
          </div>
          )}
          {vista !== "paseos" && (
          <Btn variant="ghost" small onClick={exportExcel}>
            <Icon name="stats" size={13} /> Exportar Excel
          </Btn>
          )}
        </div>
      </div>

      {vista !== "paseos" && (
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <Btn variant={grupoF === "curso" ? "primary" : "ghost"} small onClick={() => { setGrupoF("curso"); setSelected(null); }}>Del curso ({alumnos.filter(a => !a.externo).length})</Btn>
        <Btn variant={grupoF === "externos" ? "primary" : "ghost"} small onClick={() => { setGrupoF("externos"); setSelected(null); }}>Otros cursos / hermanos ({alumnos.filter(a => a.externo).length})</Btn>
        <Btn variant={grupoF === "todos" ? "primary" : "ghost"} small onClick={() => { setGrupoF("todos"); setSelected(null); }}>Todos ({alumnos.length})</Btn>
      </div>
      )}
      {vista === "paseos" ? (
        <Paseos alumnos={alumnos} cols={ALL_COLS} data={paseos} setData={setPaseos} isAdmin={isAdmin} ui={{ PALETTE, Btn, Input, Modal }} />
      ) : vista === "pendientes" ? (
        <DatosPendientes alumnos={alumnosGrupo} setAlumnos={setAlumnos} puedeEditar={isAdmin} estrecho={estrecho} />
      ) : (
      <div style={{ display: "grid", gridTemplateColumns: selected && !estrecho ? "230px 1fr" : "1fr", gap: 16 }}>
        {/* Lista */}
        <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", borderBottom: `1px solid ${PALETTE.border}`, display: "flex", flexDirection: "column", gap: 8 }}>
            <Input placeholder="Buscar alumno..." value={search} onChange={e => setSearch(e.target.value)} style={{ fontSize: 12 }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ color: PALETTE.muted, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>Ordenar por</span>
              {[[sort1,setSort1,"1°"],[sort2,setSort2,"2°"],[sort3,setSort3,"3°"]].map(([val,setter,lbl]) => (
                <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ color: PALETTE.muted, fontSize: 10, minWidth: 16 }}>{lbl}</span>
                  <select value={val} onChange={e => setter(e.target.value)} style={{ flex: 1, background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 6, padding: "3px 6px", color: PALETTE.text, fontSize: 11, outline: "none" }}>
                    {lbl !== "1°" && <option value="">— ninguno —</option>}
                    {ALL_COLS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>
          <div style={{ maxHeight: "70vh", overflowY: "auto" }}>
            {alumnosOrdenados.map(al => (
              <div key={al.id} onClick={() => { setSelected(al); setEditMode(false); }}
                style={{ padding: "10px 14px", cursor: "pointer", borderBottom: `1px solid ${PALETTE.border}`, background: selected?.id === al.id ? PALETTE.accent + "22" : "transparent" }}>
                <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "2px 8px" }}>
                  <span style={{ color: PALETTE.muted, fontSize: 10, fontWeight: 700, background: PALETTE.border + "55", borderRadius: 4, padding: "1px 5px" }}>{idVisible(al.id)}</span>
                  {al.externo && <span style={{ color: PALETTE.orange, fontSize: 10, fontWeight: 700, border: `1px solid ${PALETTE.orange}`, borderRadius: 4, padding: "0 5px" }}>{etiquetaExterno(al)}</span>}
                  <span style={{ flex: 1, minWidth: 120, color: selected?.id === al.id ? PALETTE.accent : PALETTE.text, fontSize: 13, fontWeight: 600 }}>
                    {[al.nombres, al.nombre2, al.apellidos, al.apellido2].filter(Boolean).join(" ") || al.nombre}
                  </span>
                  <span style={{ color: PALETTE.muted, fontSize: 11, whiteSpace: "nowrap", marginLeft: "auto" }}>{rutMostrar(al.rut) || "Sin RUT"}</span>
                </div>
                <div style={{ color: PALETTE.muted, fontSize: 11, marginTop: 3 }}>
                  <span style={{ opacity: .7 }}>Apoderado: </span>
                  <span style={{ marginRight: 6 }}>{rutMostrar(al.apod1_rut) || "Sin RUT"}</span>
                  <span style={{ color: PALETTE.text }}>{al.apod1_nombre || al.apoderado || "—"}</span>
                </div>
                {(al.apod2_nombre || al.apoderado2) && (
                  <div style={{ color: PALETTE.muted, fontSize: 11 }}>
                    <span style={{ opacity: .7 }}>Apod. suplente: </span>
                    <span style={{ marginRight: 6, color: rutRepetido(al.apod1_rut, al.apod2_rut) ? "#ef4444" : undefined }} title={rutRepetido(al.apod1_rut, al.apod2_rut) ? "Igual al RUT del titular" : undefined}>{rutMostrar(al.apod2_rut) || "Sin RUT"}{rutRepetido(al.apod1_rut, al.apod2_rut) ? " ⚠" : ""}</span>
                    <span style={{ color: PALETTE.text }}>{al.apod2_nombre || al.apoderado2}</span>
                  </div>
                )}
                <div style={{ color: PALETTE.muted, fontSize: 11 }}>
                  <span style={{ opacity: .7 }}>🎂 </span>{toDisplay(al.fechaNac) || "—"}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Detalle */}
        {selected && !editMode && (
          <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 24, overflowY: "auto", maxHeight: "75vh" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <div style={{ color: PALETTE.text, fontWeight: 800, fontSize: 18 }}>
                  {[selected.nombres, selected.nombre2, selected.apellidos, selected.apellido2].filter(Boolean).join(" ")}
                </div>
                <div style={{ color: PALETTE.muted, fontSize: 13 }}>{rutMostrar(selected.rut) || "Sin RUT"} · {idVisible(selected.id)}</div>
              </div>
              {isAdmin && <Btn small onClick={() => openEdit(selected)}><Icon name="edit" size={13} />Editar</Btn>}
            </div>

            {/* Todos los campos — clic para incluir/excluir de exportación */}
            <div style={{ background: PALETTE.bg, borderRadius: 10, overflow: "hidden", border: `1px solid ${PALETTE.border}`, marginBottom: 8 }}>
              <div style={{ padding: "8px 14px", borderBottom: `1px solid ${PALETTE.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: PALETTE.muted, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Datos del alumno</span>
                <span style={{ color: PALETTE.accent, fontSize: 10 }}>Clic en campo = incluir/excluir de exportación</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 }}>
                {ALL_COLS.map((c, i) => {
                  const v = c.get(selected);
                  const isSel = selCols.has(c.id);
                  return (
                    <div key={c.id} onClick={() => toggleCol(c.id)} style={{ padding: "8px 14px", borderBottom: `1px solid ${PALETTE.border}22`, borderRight: i % 2 === 0 ? `1px solid ${PALETTE.border}22` : "none", background: isSel ? PALETTE.accent + "18" : "transparent", cursor: "pointer" }}>
                      <div style={{ color: isSel ? PALETTE.accent : PALETTE.muted, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>
                        {isSel ? "✓ " : ""}{c.label}
                      </div>
                      <div style={{ color: v ? PALETTE.text : PALETTE.border, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v || "—"}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Créditos */}
            {(() => {
              const { total, detalle } = calcCreditos(selected.id, actividades, participacion, creditosManuales);
              return (
                <div style={{ background: PALETTE.bg, borderRadius: 10, border: `1px solid ${PALETTE.border}`, marginBottom: 8, overflow: "hidden" }}>
                  <div style={{ padding: "10px 14px", borderBottom: `1px solid ${PALETTE.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: PALETTE.muted, fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Créditos acumulados</span>
                    <span style={{ color: PALETTE.accent, fontSize: 20, fontWeight: 800 }}>${total.toLocaleString("es-CL")}</span>
                  </div>
                  {detalle.map((d,i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "5px 14px", borderBottom: `1px solid ${PALETTE.border}22`, alignItems: "center" }}>
                      <span style={{ color: PALETTE.text, fontSize: 11 }}>{d.fuente}</span>
                      <span style={{ color: d.tipo==="manual" ? PALETTE.purple : d.tipo==="encuesta" ? PALETTE.green : PALETTE.accent, fontWeight: 700, fontSize: 12 }}>+${d.creditos.toLocaleString("es-CL")}</span>
                    </div>
                  ))}
                  {isAdmin && (
                    <div style={{ padding: "8px 14px" }}>
                      <div style={{ color: PALETTE.muted, fontSize: 10, marginBottom: 4 }}>Agregar crédito manual</div>
                      <ManualCreditForm alumId={selected.id} creditosManuales={creditosManuales} setCreditosManuales={setCreditosManuales} />
                    </div>
                  )}
                </div>
              );
            })()}
            <SecTitle t="Datos completos" />
            <InfoRow label="Primer nombre" value={selected.nombres} />
            <InfoRow label="Segundo nombre" value={selected.nombre2} />
            <InfoRow label="Apellido paterno" value={selected.apellidos} />
            <InfoRow label="Apellido materno" value={selected.apellido2} />
            <InfoRow label="RUT" value={rutMostrar(selected.rut)} />
            <InfoRow label="Fecha de nacimiento" value={toDisplay(selected.fechaNac)} />
            <InfoRow label="Sexo" value={selected.sexo === "M" ? "Masculino" : "Femenino"} />
            <SecTitle t="Apoderado titular" />
            <InfoRow label="Nombre" value={selected.apod1_nombre || selected.apoderado} />
            <InfoRow label="RUT" value={rutMostrar(selected.apod1_rut)} />
            <InfoRow label="Sexo" value={selected.apod1_sexo === "M" ? "Masculino" : selected.apod1_sexo === "F" ? "Femenino" : ""} />
            <InfoRow label="Teléfono" value={selected.apod1_cel || selected.telefono} />
            {(selected.apod2_nombre || selected.apoderado2) && <>
              <SecTitle t="Apoderado suplente" />
              <InfoRow label="Nombre" value={selected.apod2_nombre || selected.apoderado2} />
              <InfoRow label="RUT" value={rutMostrar(selected.apod2_rut)} />
              <InfoRow label="Sexo" value={selected.apod2_sexo === "M" ? "Masculino" : selected.apod2_sexo === "F" ? "Femenino" : ""} />
              <InfoRow label="Teléfono" value={selected.apod2_cel} />
            </>}
          </div>
        )}

        {/* Edición */}
        {selected && editMode && (
          <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, padding: 24, overflowY: "auto", maxHeight: "75vh" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <span style={{ color: PALETTE.text, fontWeight: 700, fontSize: 16 }}>Editar ficha</span>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn variant="ghost" small onClick={() => setEditMode(false)}>Cancelar</Btn>
                <Btn small onClick={save}>Guardar</Btn>
              </div>
            </div>
            <BloqueExterno form={form} setForm={setForm} alumnos={alumnos} excluirId={selected?.id} />
            <SecTitle t="Datos del alumno" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 8 }}>
              <Field label="Apellido paterno"><Input value={form.apellidos} onChange={e => setForm(f=>({...f,apellidos:e.target.value}))} /></Field>
              <Field label="Apellido materno"><Input value={form.apellido2} onChange={e => setForm(f=>({...f,apellido2:e.target.value}))} /></Field>
              <Field label="Primer nombre"><Input value={form.nombre} onChange={e => setForm(f=>({...f,nombre:e.target.value}))} /></Field>
              <Field label="Segundo nombre"><Input value={form.nombre2} onChange={e => setForm(f=>({...f,nombre2:e.target.value}))} /></Field>
              <Field label="RUT"><Input value={form.rut} onChange={e => setForm(f=>({...f,rut:e.target.value}))} placeholder="12345678-9" /></Field>
              <Field label="Fecha nacimiento (DD-MM-AAAA)"><DateInput value={form.fechaNac} onChange={v => setForm(f=>({...f,fechaNac:v}))} /></Field>
              <Field label="Sexo"><Select value={form.sexo} onChange={e => setForm(f=>({...f,sexo:e.target.value}))}><option value="M">Masculino</option><option value="F">Femenino</option></Select></Field>
            </div>
            <SecTitle t="Apoderado titular" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 8 }}>
              <Field label="Nombre"><Input value={form.apod1_nombre} onChange={e => setForm(f=>({...f,apod1_nombre:e.target.value.toUpperCase()}))} /></Field>
              <Field label="RUT"><Input value={form.apod1_rut} onChange={e => setForm(f=>({...f,apod1_rut:e.target.value}))} placeholder="12345678-9" /></Field>
              <Field label="Teléfono"><Input value={form.apod1_cel} onChange={e => setForm(f=>({...f,apod1_cel:e.target.value}))} /></Field>
              <Field label="Email"><Input type="email" value={form.apod1_email} onChange={e => setForm(f=>({...f,apod1_email:e.target.value}))} /></Field>
              <Field label="Fecha nacimiento (DD-MM-AAAA)"><DateInput value={form.apod1_fnac} onChange={v => setForm(f=>({...f,apod1_fnac:v}))} /></Field>
              <Field label="Sexo"><Select value={form.apod1_sexo||""} onChange={e => setForm(f=>({...f,apod1_sexo:e.target.value}))}><option value="">— sin indicar —</option><option value="M">Masculino</option><option value="F">Femenino</option></Select></Field>
            </div>
            <SecTitle t="Apoderado suplente" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Field label="Nombre"><Input value={form.apod2_nombre} onChange={e => setForm(f=>({...f,apod2_nombre:e.target.value.toUpperCase()}))} /></Field>
              <Field label="RUT"><Input value={form.apod2_rut} onChange={e => setForm(f=>({...f,apod2_rut:e.target.value}))} placeholder="12345678-9" />{rutRepetido(form.apod1_rut, form.apod2_rut) && <div style={{ color: "#ef4444", fontSize: 11, marginTop: 4 }}>⚠ Es el mismo RUT del apoderado titular. Corrígelo o déjalo vacío.</div>}</Field>
              <Field label="Teléfono"><Input value={form.apod2_cel} onChange={e => setForm(f=>({...f,apod2_cel:e.target.value}))} /></Field>
              <Field label="Email"><Input type="email" value={form.apod2_email} onChange={e => setForm(f=>({...f,apod2_email:e.target.value}))} /></Field>
              <Field label="Fecha nacimiento (DD-MM-AAAA)"><DateInput value={form.apod2_fnac} onChange={v => setForm(f=>({...f,apod2_fnac:v}))} /></Field>
              <Field label="Sexo"><Select value={form.apod2_sexo||""} onChange={e => setForm(f=>({...f,apod2_sexo:e.target.value}))}><option value="">— sin indicar —</option><option value="M">Masculino</option><option value="F">Femenino</option></Select></Field>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};


// ── Colaboraciones seed ──────────────────────────────────────────────────────
const SEED_COLABORACIONES = [{"id": "col_a17", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a17", "nombre": "Vicente Loyola", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a17_0", "descripcion": "3 bebidas de 3 litros", "valor": 0, "entregado": false}, {"id": "ins_a17_1", "descripcion": "2 cilindros de gas 5kg", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a2", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a2", "nombre": "Liliana Aguado", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a2_0", "descripcion": "1 litro de aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a15", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a15", "nombre": "Roberto Lillo", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a15_0", "descripcion": "3 bebidas de 3 litros", "valor": 0, "entregado": false}, {"id": "ins_a15_1", "descripcion": "tickets de ventas", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a30", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a30", "nombre": "Josefa Orellana", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a30_0", "descripcion": "máquina de pago", "valor": 0, "entregado": false}, {"id": "ins_a30_1", "descripcion": "bebida 3 lts", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a44", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a44", "nombre": "Laura Villegas", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a44_0", "descripcion": "salchichas", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a10", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a10", "nombre": "Bastián Ferrada", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a10_0", "descripcion": "ketchup", "valor": 0, "entregado": false}, {"id": "ins_a10_1", "descripcion": "mostaza", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a24", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a24", "nombre": "María Montanchez", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a24_0", "descripcion": "mostaza", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a3", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a3", "nombre": "Simón Bahamondes", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a3_0", "descripcion": "freidora", "valor": 0, "entregado": false}, {"id": "ins_a3_1", "descripcion": "espumadera", "valor": 0, "entregado": false}, {"id": "ins_a3_2", "descripcion": "olla grande", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a4", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a4", "nombre": "Mia Caraballo", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a4_0", "descripcion": "freidora", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a39", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a39", "nombre": "Isabella Terán", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a39_0", "descripcion": "3 bebidas de 3 litros", "valor": 0, "entregado": false}, {"id": "ins_a39_1", "descripcion": "tarro de café 400gr", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a5", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a5", "nombre": "Tomás Carmona", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a5_0", "descripcion": "salchichas", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a35", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a35", "nombre": "Agustina Rivera", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a35_0", "descripcion": "1 litro de aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a45", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a45", "nombre": "Amir Zacarias", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a45_0", "descripcion": "ketchup", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a25", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a25", "nombre": "Ignacio Mora", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a25_0", "descripcion": "jugos", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a11", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a11", "nombre": "Korina Gallardo", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a11_0", "descripcion": "mostaza", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a34", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a34", "nombre": "Gahel Pinto", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a34_0", "descripcion": "freidora", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a16", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a16", "nombre": "Fredy Lino", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a16_0", "descripcion": "aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a9", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a9", "nombre": "Maite Echavarria", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a9_0", "descripcion": "aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a23", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a23", "nombre": "Aranza Molina", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a23_0", "descripcion": "aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a19", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a19", "nombre": "Amanda Martínez", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a19_0", "descripcion": "cooperación", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a43", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a43", "nombre": "Millan Vicuña", "cuota": 5000, "cuotaPagada": false, "insumos": [], "notas": ""}, {"id": "col_a13", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a13", "nombre": "Diego González", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a13_0", "descripcion": "mayonesa", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a6", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a6", "nombre": "Luciana Cordovez", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a6_0", "descripcion": "aceite", "valor": 0, "entregado": false}, {"id": "ins_a6_1", "descripcion": "ketchup", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a28", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a28", "nombre": "Matteo Notari", "cuota": 5000, "cuotaPagada": false, "insumos": [], "notas": ""}, {"id": "col_a8", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a8", "nombre": "Mathias Díaz", "cuota": 5000, "cuotaPagada": false, "insumos": [], "notas": ""}, {"id": "col_a37", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a37", "nombre": "Emiliano Soto", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a37_0", "descripcion": "20 vienesas", "valor": 0, "entregado": false}, {"id": "ins_a37_1", "descripcion": "cocinilla", "valor": 0, "entregado": false}, {"id": "ins_a37_2", "descripcion": "bowl", "valor": 0, "entregado": false}, {"id": "ins_a37_3", "descripcion": "cuchillos", "valor": 0, "entregado": false}, {"id": "ins_a37_4", "descripcion": "gas", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a22", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a22", "nombre": "Derek Mina", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a22_0", "descripcion": "ayuda en stand", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a27", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a27", "nombre": "Thiago Muñoz", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a27_0", "descripcion": "aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a20", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a20", "nombre": "Benjamin Medina", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a20_0", "descripcion": "aceite", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a41", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a41", "nombre": "Matías Vásquez", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a41_0", "descripcion": "ayuda en stand", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a18", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a18", "nombre": "Amparo Marchant", "cuota": 5000, "cuotaPagada": false, "insumos": [{"id": "ins_a18_0", "descripcion": "ayuda en stand", "valor": 0, "entregado": false}], "notas": ""}, {"id": "col_a33", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a33", "nombre": "Gemma Pesantez", "cuota": 5000, "cuotaPagada": false, "insumos": [], "notas": ""}, {"id": "col_a40", "actividadId": "69d065cd05f1350df287494c", "actividadNombre": "Copa Kids 2026", "alumId": "a40", "nombre": "Bruno Trujillo", "cuota": 5000, "cuotaPagada": false, "insumos": [], "notas": ""}];

// ── Map DB rows to app format ────────────────────────────────────────────────
const dbToAlumno = r => ({
  id: r.id,
  nombres: r.nombres || "", nombre2: r.nombre2 || "",
  apellidos: r.apellidos || "", apellido2: r.apellido2 || "",
  nombre: r.nombre || ((r.apellidos || "") + " " + (r.nombres || "")).toUpperCase().trim(),
  rut: r.rut || "",
  fechaNac: r.fecha_nac || "", sexo: r.sexo || "M",
  apoderado: r.apoderado || "", apoderado2: r.apoderado2 || "",
  telefono: r.telefono || "", email: r.email || "",
  observaciones: r.observaciones || "", socioAprendilandia: r.socio_aprendilandia || false,
  externo: !!r.externo, cursoExterno: r.curso_externo || "", vinculo: r.vinculo || "",
  apod1_nombre: r.apod1_nombre || "", apod1_rut: r.apod1_rut || "",
  apod1_cel: r.apod1_cel || "", apod1_email: r.apod1_email || "", apod1_fnac: r.apod1_fnac || "", apod1_sexo: r.apod1_sexo || "",
  apod2_nombre: r.apod2_nombre || "", apod2_rut: r.apod2_rut || "",
  apod2_cel: r.apod2_cel || "", apod2_email: r.apod2_email || "", apod2_fnac: r.apod2_fnac || "", apod2_sexo: r.apod2_sexo || "",
});
const alumnoToDB = a => ({
  id: a.id, nombres: a.nombres, nombre2: a.nombre2 || "",
  apellidos: a.apellidos, apellido2: a.apellido2 || "",
  nombre: a.nombre, rut: rutGuardar(a.rut || ""),
  fecha_nac: a.fechaNac, sexo: a.sexo,
  apoderado: a.apoderado, apoderado2: a.apoderado2,
  telefono: a.telefono, email: a.email,
  observaciones: a.observaciones, socio_aprendilandia: a.socioAprendilandia,
  externo: !!a.externo, curso_externo: a.cursoExterno || "", vinculo: a.vinculo || "",
  apod1_nombre: a.apod1_nombre || "", apod1_rut: rutGuardar(a.apod1_rut || ""),
  apod1_cel: a.apod1_cel || "", apod1_email: a.apod1_email || "", apod1_fnac: a.apod1_fnac || "", apod1_sexo: a.apod1_sexo || "",
  apod2_nombre: a.apod2_nombre || "", apod2_rut: rutGuardar(a.apod2_rut || ""),
  apod2_cel: a.apod2_cel || "", apod2_email: a.apod2_email || "", apod2_fnac: a.apod2_fnac || "", apod2_sexo: a.apod2_sexo || "",
});
const dbToAct = r => ({ id: r.id, nombre: r.nombre, fecha: r.fecha || "", tipos: r.tipos || [], recurrencia: r.recurrencia || "Anual", estado: r.estado || "No activada", descripcion: r.descripcion || "", _encuestaId: r.encuesta_id || null, subactividades: r.subactividades || [], acumulaCreditos: r.acumula_creditos || false, valorCredito: r.valor_credito || 0, labelCredito: r.label_credito || "unidad" });
const actToDB = a => ({ id: a.id, nombre: a.nombre, fecha: a.fecha, tipos: a.tipos, recurrencia: a.recurrencia, estado: a.estado, descripcion: a.descripcion || "", encuesta_id: a._encuestaId || null, subactividades: a.subactividades || [], acumula_creditos: a.acumulaCreditos || false, valor_credito: a.valorCredito || 0, label_credito: a.labelCredito || "unidad" });
const dbToEnc = r => ({ id: r.id, nombre: r.nombre, fecha: r.fecha || "", descripcion: r.descripcion || "", estado: r.estado, actividadId: r.actividad_id || null, opciones: r.opciones || [], respuestas: r.respuestas || {}, _encuestaId: r.encuesta_id });
const encToDB = e => ({ id: e.id, nombre: e.nombre, fecha: e.fecha || "", descripcion: e.descripcion || "", estado: e.estado, actividad_id: e.actividadId || null, opciones: e.opciones, respuestas: e.respuestas });

export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [acceso, setAcceso] = useState(null);
  const [accesoError, setAccesoError] = useState("");
  const userOk = acceso?.estado === "aprobado";
  const userReal = userOk ? { email: acceso.email, nombre: acceso.nombre || acceso.email, rol: acceso.rol, alumId: acceso.alum_id, grupos: acceso.grupos || [] } : null;
  const puedeEscribir = userReal?.rol === "admin"; // guardar datos depende de la sesión real, no de la vista previa
  const [verComo, setVerComo] = useState(null);           // vista previa de otro perfil (solo administradores)
  const [verComoModal, setVerComoModal] = useState(null);
  const user = userReal && verComo && userReal.rol === "admin" ? { ...userReal, rol: verComo.rol, grupos: verComo.grupos } : userReal;
  // Alumnos: sin menú de clic derecho (copiar/pegar/guardar imagen). Solo afecta ese menú; el teclado sigue igual.
  const sinClicDerecho = user?.rol === "alumno";
  useEffect(() => {
    if (!sinClicDerecho) return;
    const bloquear = (e) => e.preventDefault();
    document.addEventListener("contextmenu", bloquear);
    return () => document.removeEventListener("contextmenu", bloquear);
  }, [sinClicDerecho]);
  const [page, setPage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [visibility, setVisibility] = useState(SEED_VISIBILITY);
  const [gruposCfg, setGruposCfg] = useState({ grupos: [], permisos: {} });
  const [paseos, setPaseos] = useState({ eventos: [] });
  const paseosEditado = useRef(false);   // solo se guarda si el administrador cambió algo (así nunca se pisa lo guardado con una lista vacía)
  const actualizarPaseos = (fn) => { paseosEditado.current = true; setPaseos(fn); };

  const [alumnos, setAlumnos] = useState(SEED_ALUMNOS);
  const [actividades, setActividades] = useState(SEED_ACTIVIDADES);
  const [tipos, setTipos] = useState(SEED_TIPOS);
  const [encuestas, setEncuestas] = useState(SEED_ENCUESTAS);
  const [participacion, setParticipacion] = useState(SEED_PARTICIPACION);
  const [colaboraciones, setColaboraciones] = useState(() => S.get("ge_colaboraciones") || SEED_COLABORACIONES);
  const [creditosManuales, setCreditosManuales] = useState(() => S.get("ge_creditos_manuales") || {});

  const initialized = useRef(false);

  // ── Load all data from Supabase on mount ──────────────────────────────────
  // ── Sesión de Google ──────────────────────────────────────────────────────
  useEffect(() => {
    // Borrar claves antiguas que pudieron quedar guardadas en este navegador
    ["ge_claves", "ge_cuentas_alumnos", "ge_session"].forEach(k => { try { localStorage.removeItem(k); } catch {} });
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, ses) => setSession(ses));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Presupuestos (otra pestaña) pregunta con qué correo se está aquí, para usar la misma cuenta.
  // Solo se entrega el correo, nunca la sesión.
  useEffect(() => {
    const ORIGEN_PRESUPUESTOS = "https://presupuestos-olive.vercel.app";
    const responder = (e) => {
      if (e.origin !== ORIGEN_PRESUPUESTOS || e.data?.tipo !== "pedir-usuario") return;
      e.source?.postMessage({ tipo: "usuario", email: session?.user?.email || null }, e.origin);
    };
    window.addEventListener("message", responder);
    return () => window.removeEventListener("message", responder);
  }, [session?.user?.email]);

  const verificarAcceso = async () => {
    setAccesoError("");
    const nombre = session?.user?.user_metadata?.full_name || session?.user?.email || "";
    const { data, error } = await supabase.rpc("solicitar_acceso", { p_nombre: nombre });
    if (error) { setAccesoError(error.message); return; }
    setAcceso(Array.isArray(data) ? data[0] : data);
  };

  useEffect(() => {
    if (!session) { setAcceso(null); setAccesoError(""); return; }
    verificarAcceso();
  }, [session?.user?.id]);

  useEffect(() => {
    if (userOk) setPage(paginaInicial(acceso.rol));
  }, [userOk]);

  // ── Cargar datos solo cuando el acceso está aprobado ──────────────────────
  useEffect(() => {
    if (!userOk || initialized.current) return;
    initialized.current = true;
    (async () => {
      setLoading(true);
      try {
        const [dbAlumnos, dbTipos, dbActividades, dbEnc, dbPart, dbVis, dbGrupos, dbPaseos] = await Promise.all([
          DB.getAll('alumnos'), DB.getAll('tipos'), DB.getAll('actividades'),
          DB.getAll('encuestas'), DB.getAll('participacion'),
          DB.getConfig('visibility'),
          DB.getConfig('grupos'),
          DB.getConfig('paseos'),
        ]);

        if (dbAlumnos?.length) setAlumnos(dbAlumnos.map(dbToAlumno));
        else await DB.upsert('alumnos', SEED_ALUMNOS.map(alumnoToDB));

        if (dbTipos?.length) setTipos(dbTipos);
        else await DB.upsert('tipos', SEED_TIPOS);

        if (dbActividades?.length) setActividades(dbActividades.map(dbToAct));
        else await DB.upsert('actividades', SEED_ACTIVIDADES.map(actToDB));

        if (dbEnc?.length) setEncuestas(dbEnc.map(dbToEnc));
        else await DB.upsert('encuestas', SEED_ENCUESTAS.map(encToDB));

        if (dbPart?.length) {
          const partObj = {};
          dbPart.forEach(r => {
            if (!partObj[r.act_id]) partObj[r.act_id] = {};
            if (r.subs && Array.isArray(r.subs) && r.subs.length > 0) {
              partObj[r.act_id][r.alum_id] = { subs: r.subs };
            } else {
              partObj[r.act_id][r.alum_id] = r.participo;
            }
          });
          setParticipacion(partObj);
        } else {
          const rows = [];
          Object.entries(SEED_PARTICIPACION).forEach(([actId, alums]) =>
            Object.entries(alums).forEach(([alumId, v]) => rows.push({ act_id: actId, alum_id: alumId, participo: v }))
          );
          await DB.upsertPK('participacion', rows, 'act_id,alum_id');
        }

        if (dbVis) setVisibility(dbVis);
        if (dbGrupos) setGruposCfg({ grupos: dbGrupos.grupos || [], permisos: dbGrupos.permisos || {} });
        if (dbPaseos?.eventos) setPaseos({ eventos: dbPaseos.eventos });
      } catch (e) { console.error("Load error", e); }
      setLoading(false);
    })();
  }, [userOk]);

  // ── Auto-save to Supabase ─────────────────────────────────────────────────
  const saveTimeout = useRef({});
  const debounceSave = (key, fn, delay = 1200) => {
    clearTimeout(saveTimeout.current[key]);
    saveTimeout.current[key] = setTimeout(fn, delay);
  };

  useEffect(() => { if (!loading && puedeEscribir) debounceSave('alumnos', () => DB.upsert('alumnos', alumnos.map(alumnoToDB))); }, [alumnos, loading]);
  useEffect(() => { if (!loading && puedeEscribir) debounceSave('tipos', () => DB.upsert('tipos', tipos)); }, [tipos, loading]);
  useEffect(() => { if (!loading && puedeEscribir) debounceSave('actividades', () => DB.upsert('actividades', actividades.map(actToDB))); }, [actividades, loading]);
  useEffect(() => { if (!loading && puedeEscribir) debounceSave('encuestas', () => DB.upsert('encuestas', encuestas.map(encToDB))); }, [encuestas, loading]);
  useEffect(() => { if (!loading && puedeEscribir) debounceSave('visibility', () => DB.setConfig('visibility', visibility)); }, [visibility, loading]);
  useEffect(() => { if (!loading && puedeEscribir) debounceSave('grupos', () => DB.setConfig('grupos', gruposCfg)); }, [gruposCfg, loading]);
  useEffect(() => { if (!loading && puedeEscribir && paseosEditado.current) debounceSave('paseos', () => DB.setConfig('paseos', paseos)); }, [paseos, loading]);
  useEffect(() => { S.set("ge_colaboraciones", colaboraciones); }, [colaboraciones]);
  useEffect(() => { S.set("ge_creditos_manuales", creditosManuales); }, [creditosManuales]);
  // Participacion saves individually per change (more granular)
  const prevPart = useRef(null);
  useEffect(() => {
    if (loading || !puedeEscribir) return;
    const prev = prevPart.current;
    prevPart.current = participacion;
    if (!prev) return;
    const rows = [];
    Object.entries(participacion).forEach(([actId, alums]) =>
      Object.entries(alums).forEach(([alumId, v]) => {
        if (!prev[actId] || JSON.stringify(prev[actId][alumId]) !== JSON.stringify(v)) {
          if (v?.subs) {
            rows.push({ act_id: actId, alum_id: alumId, participo: v.subs.length > 0, subs: v.subs });
          } else {
            rows.push({ act_id: actId, alum_id: alumId, participo: !!v, subs: [] });
          }
        }
      })
    );
    if (rows.length) DB.upsertPK('participacion', rows, 'act_id,alum_id');
  }, [participacion, loading]);

  const handleLogout = async () => { await supabase.auth.signOut(); setAcceso(null); setPage("dashboard"); };

  if (!authReady) return <Cargando />;
  if (!session) return <LoginGoogle />;
  if (!acceso) return accesoError
    ? <PantallaAcceso error={accesoError} email={session.user.email} onRefresh={verificarAcceso} onLogout={handleLogout} />
    : <Cargando texto="Verificando acceso..." />;
  if (!userOk) return <PantallaAcceso acceso={acceso} email={session.user.email} onRefresh={verificarAcceso} onLogout={handleLogout} />;
  if (loading) return (
    <div style={{ minHeight: "100vh", background: PALETTE.bg, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
      <div style={{ width: 40, height: 40, border: `4px solid ${PALETTE.border}`, borderTop: `4px solid ${PALETTE.accent}`, borderRadius: "50%", animation: "spin 1s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <span style={{ color: PALETTE.muted, fontSize: 14 }}>Cargando datos...</span>
    </div>
  );

  const isAdmin = user.rol === "admin";

  // Nav visible según rol
  const isCollab = user.rol === "collab";
  const isDirectivo = user.rol === "directivo";
  const nav = NAV_ITEMS.filter(item => {
    if (isAdmin) return true;
    if (isCollab) return item.id === "colaboraciones"; // collab only sees colaboraciones
    // Directivo: solo lectura; las secciones las define el administrador en Usuarios → Secciones visibles
    if (isDirectivo) return item.id !== "usuarios" && (visibility.directivo?.[item.id] ?? DIRECTIVO_POR_DEFECTO[item.id] ?? false);
    if (item.id === "usuarios" || item.id === "tipos" || item.id === "presupuestos" || item.id === "archivos") return false;
    if (user.rol === "alumno") return item.id === "aprendo";
    if (item.id === "aprendo") return true;
    return visibility[item.id] !== false;
  });

  // Si la página actual ya no es visible, ir al dashboard
  const validPage = nav.find(n => n.id === page) ? page : (nav.find(n => !n.externo)?.id || "dashboard");

  const goTo = (id) => {
    const item = NAV_ITEMS.find(n => n.id === id);
    // Pestaña con nombre fijo: se reutiliza la misma pestaña de Presupuestos.
    // Sin "noopener" para que Presupuestos pueda volver a esta pestaña y consultar la cuenta activa.
    if (item?.externo) { const w = window.open(item.externo, "presupuestos"); w?.focus(); setSidebarOpen(false); return; }
    setPage(id); setSidebarOpen(false);
  };
  const alumnosCurso = alumnos.filter(a => !a.externo);   // encuestas, participación y estadísticas: solo el curso
  const props = { alumnos: alumnosCurso, actividades, tipos, encuestas, participacion, setAlumnos, setActividades, setTipos, setEncuestas, setParticipacion, isAdmin, creditosManuales, setCreditosManuales };

  const renderPage = () => {
    switch (validPage) {
      case "dashboard":     return <Dashboard {...props} onNavigate={goTo} />;
      case "alumnos":       return <Alumnos {...props} alumnos={alumnos} creditosManuales={creditosManuales} />;
      case "actividades":   return <Actividades {...props} />;
      case "participacion": return <Participacion {...props} encuestas={encuestas} />;
      case "encuestas":     return <Encuestas {...props} actividades={actividades} setActividades={setActividades} />;
      case "estadisticas":  return <Estadisticas {...props} />;
      case "tipos":         return <TiposActividad {...props} />;
      case "ficha":         return <Fichas alumnos={alumnos} setAlumnos={setAlumnos} isAdmin={isAdmin} actividades={actividades} participacion={participacion} creditosManuales={creditosManuales} setCreditosManuales={setCreditosManuales} paseos={paseos} setPaseos={actualizarPaseos} />;
      case "colaboraciones": return <Colaboraciones alumnos={alumnosCurso} colaboraciones={colaboraciones} setColaboraciones={setColaboraciones} isAdmin={isAdmin} />;
      case "aprendo":       return <PermisosContext.Provider value={{ puede: crearPuede(user.rol, user.grupos, gruposCfg), email: user.email, alumId: user.alumId, esAdmin: isAdmin, alumnos }}><Aprendo /></PermisosContext.Provider>;
      case "archivos":      return (isAdmin || isDirectivo) ? <Archivos supabase={supabase} user={user} ui={{ PALETTE, Btn, Input, Modal }} /> : null;
      case "usuarios":      return <Usuarios visibility={visibility} setVisibility={setVisibility} alumnos={alumnos} miEmail={user.email} gruposCfg={gruposCfg} setGruposCfg={setGruposCfg} />;
      default: return null;
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: PALETTE.bg, fontFamily: "'Segoe UI', system-ui, sans-serif", color: PALETTE.text }}>
      {/* Vista previa de perfiles (solo administradores) */}
      {verComoModal && (
        <Modal title="Ver la app como…" onClose={() => setVerComoModal(null)}>
          <p style={{ color: PALETTE.muted, fontSize: 13, marginTop: 0 }}>Muestra la app tal como la ve ese perfil, en solo lectura. No cambia tus datos ni tu sesión.</p>
          <Field label="Perfil">
            <Select value={verComoModal.rol} onChange={e => setVerComoModal(m => ({ ...m, rol: e.target.value }))}>
              {Object.entries(ROL_LABEL).filter(([k]) => k !== "admin").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          {gruposCfg.grupos.length > 0 && ["alumno", "viewer", "collab"].includes(verComoModal.rol) && (
            <Field label="Grupo (define qué ramos y actividades ve)">
              <Select value={verComoModal.grupo} onChange={e => setVerComoModal(m => ({ ...m, grupo: e.target.value }))}>
                <option value="">— Sin grupo —</option>
                {gruposCfg.grupos.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}
              </Select>
            </Field>
          )}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setVerComoModal(null)}>Cancelar</Btn>
            <Btn onClick={() => {
              const grupos = verComoModal.grupo && ["alumno", "viewer", "collab"].includes(verComoModal.rol) ? [verComoModal.grupo] : [];
              setVerComo({ rol: verComoModal.rol, grupos });
              setPage(paginaInicial(verComoModal.rol));
              setVerComoModal(null);
            }}>Ver</Btn>
          </div>
        </Modal>
      )}
      {verComo && (
        <div style={{ position: "fixed", bottom: 16, left: "50%", transform: "translateX(-50%)", zIndex: 900, background: PALETTE.purple, color: "white", borderRadius: 24, padding: "8px 8px 8px 18px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 6px 24px rgba(0,0,0,0.5)", fontSize: 13, fontWeight: 600, maxWidth: "94vw" }}>
          <span>👁 Vista previa: {ROL_LABEL[verComo.rol]}{verComo.grupos[0] ? ` · ${gruposCfg.grupos.find(g => g.id === verComo.grupos[0])?.nombre || ""}` : ""}</span>
          <button onClick={() => { setVerComo(null); setPage("dashboard"); }} style={{ background: "white", color: PALETTE.purple, border: "none", borderRadius: 16, padding: "6px 14px", fontWeight: 800, cursor: "pointer", fontSize: 12, whiteSpace: "nowrap" }}>Salir de la vista previa</button>
        </div>
      )}

      {/* Header */}
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 56, background: PALETTE.card, borderBottom: `1px solid ${PALETTE.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px", zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => setSidebarOpen(s => !s)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.text, padding: 4 }}>
            <Icon name="menu" size={22} />
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ background: PALETTE.accent, borderRadius: 10, padding: 6 }}><Icon name="graduacion" size={16} color="white" /></div>
            <span style={{ fontWeight: 800, fontSize: 17 }}>GestiónEscolar</span>
          </div>
        </div>
        {/* User info + logout */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {userReal.rol === "admin" && !verComo && (
            <button onClick={() => setVerComoModal({ rol: "alumno", grupo: "" })} title="Ver la app como otro perfil"
              style={{ background: PALETTE.purple + "22", border: `1px solid ${PALETTE.purple}66`, borderRadius: 8, cursor: "pointer", color: PALETTE.purple, padding: "6px 10px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
              {typeof window !== "undefined" && window.innerWidth < 700 ? "👁" : "👁 Ver como"}
            </button>
          )}
          <div style={{ textAlign: "right" }}>
            <div style={{ color: PALETTE.text, fontSize: 12, fontWeight: 700 }}>{user.nombre}</div>
            <div style={{ color: isAdmin ? PALETTE.accent : PALETTE.green, fontSize: 10 }}>{isAdmin ? "Administrador" : (ROL_LABEL[user.rol] || "Solo vista")}</div>
          </div>
          <button onClick={handleLogout} title="Cerrar sesión" style={{ background: PALETTE.red + "22", border: `1px solid ${PALETTE.red}44`, borderRadius: 8, cursor: "pointer", color: PALETTE.red, padding: "6px 10px", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}>
            Salir
          </button>
        </div>
      </div>

      {/* Sidebar */}
      {sidebarOpen && (
        <div style={{ position: "fixed", inset: 0, zIndex: 200 }}>
          <div onClick={() => setSidebarOpen(false)} style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.4)" }} />
          <div style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: 260, background: PALETTE.card, borderRight: `1px solid ${PALETTE.border}`, overflowY: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: `1px solid ${PALETTE.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ background: PALETTE.accent, borderRadius: 10, padding: 8 }}><Icon name="graduacion" size={18} color="white" /></div>
                <span style={{ fontWeight: 800, fontSize: 17 }}>GestiónEscolar</span>
              </div>
              <button onClick={() => setSidebarOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: PALETTE.muted }}><Icon name="close" size={20} /></button>
            </div>
            <nav style={{ padding: "12px 0" }}>
              {nav.map(item => (
                <button key={item.id} onClick={() => goTo(item.id)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "13px 20px", background: validPage === item.id ? PALETTE.accent : "transparent", border: "none", cursor: "pointer", color: validPage === item.id ? "white" : PALETTE.muted, fontSize: 14, fontWeight: validPage === item.id ? 700 : 500, textAlign: "left" }}>
                  <Icon name={item.icon} size={18} color={validPage === item.id ? "white" : PALETTE.muted} />
                  {item.label}
                </button>
              ))}
            </nav>
            {/* Logout en sidebar */}
            <div style={{ padding: "12px 20px", borderTop: `1px solid ${PALETTE.border}` }}>
              <div style={{ color: PALETTE.muted, fontSize: 12, marginBottom: 4 }}>Sesión: <strong style={{ color: PALETTE.text }}>{user.nombre}</strong></div>
              <button onClick={handleLogout} style={{ background: PALETTE.red + "22", border: `1px solid ${PALETTE.red}44`, borderRadius: 8, cursor: "pointer", color: PALETTE.red, padding: "6px 14px", fontSize: 12, fontWeight: 600, width: "100%" }}>
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div style={{ paddingTop: 56 }}>
        <div style={{ maxWidth: validPage === "ficha" ? 1400 : 900, margin: "0 auto", padding: "24px 16px" }}>
          {renderPage()}
        </div>
      </div>
    </div>
  );
}
