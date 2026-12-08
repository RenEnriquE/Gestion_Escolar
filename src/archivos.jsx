import { useEffect, useMemo, useRef, useState } from "react";

// Sección "Archivos": subir y bajar archivos pequeños (texto, imágenes, audios, documentos).
// Acceso: solo administradores y directivos (lo exige Supabase, no solo la pantalla).
// Archivos en el bucket privado "archivos"; los datos (nombre, quién subió, nota) en la tabla "archivos".

const BUCKET = "archivos";
const MAX_MB = 10;
const MAX_BYTES = MAX_MB * 1024 * 1024;

const TIPOS = {
  imagen:    { label: "Imágenes",   icono: "🖼️", exts: { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" } },
  audio:     { label: "Audios",     icono: "🎵", exts: { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", opus: "audio/ogg", aac: "audio/aac", webm: "audio/webm" } },
  texto:     { label: "Textos",     icono: "📝", exts: { txt: "text/plain", csv: "text/csv", md: "text/markdown", json: "application/json" } },
  documento: { label: "Documentos", icono: "📄", exts: {
    pdf: "application/pdf", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  } },
};
const EXT_INFO = {};
Object.entries(TIPOS).forEach(([tipo, t]) => Object.entries(t.exts).forEach(([ext, mime]) => { EXT_INFO[ext] = { tipo, mime }; }));
const ACCEPT = Object.keys(EXT_INFO).map(e => "." + e).join(",");

const extDe = (nombre) => (nombre.split(".").pop() || "").toLowerCase();
const fmtTam = (b) => {
  if (b == null) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
};
const fmtFecha = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" }) + " " +
    d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
};

export default function Archivos({ supabase, user, ui }) {
  const { PALETTE, Btn, Input, Modal } = ui;
  const miEmail = (user.email || "").toLowerCase();
  const esAdmin = user.rol === "admin";

  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [miniaturas, setMiniaturas] = useState({});
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [nota, setNota] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [mensajes, setMensajes] = useState([]);
  const [arrastrando, setArrastrando] = useState(false);
  const [vista, setVista] = useState(null);       // { item, url, texto }
  const [aBorrar, setABorrar] = useState(null);
  const [ocupado, setOcupado] = useState(null);   // id del archivo en operación
  const inputRef = useRef(null);

  const cargar = async () => {
    setCargando(true);
    const { data, error: e } = await supabase.from("archivos").select("*").order("subido_en", { ascending: false });
    if (e) {
      setError(/relation|does not exist|schema cache/i.test(e.message || "")
        ? "Falta crear la tabla de archivos en Supabase (ejecutar supabase_archivos.sql)."
        : `No se pudieron cargar los archivos: ${e.message}`);
      setItems([]); setCargando(false); return;
    }
    setError("");
    setItems(data || []);
    setCargando(false);
    // Miniaturas de las imágenes (enlaces temporales de 1 hora)
    const rutas = (data || []).filter(a => a.tipo === "imagen").slice(0, 80).map(a => a.ruta);
    if (rutas.length) {
      const { data: urls } = await supabase.storage.from(BUCKET).createSignedUrls(rutas, 3600);
      const m = {};
      (urls || []).forEach(u => { if (u.signedUrl) m[u.path] = u.signedUrl; });
      setMiniaturas(m);
    } else setMiniaturas({});
  };
  useEffect(() => { cargar(); }, []);

  const subir = async (lista) => {
    const archivos = Array.from(lista || []);
    if (!archivos.length) return;
    setSubiendo(true);
    setMensajes([]);
    const resultado = [];
    for (const f of archivos) {
      const ext = extDe(f.name);
      const info = EXT_INFO[ext];
      if (!info) { resultado.push({ ok: false, texto: `${f.name}: tipo de archivo no permitido` }); continue; }
      if (f.size > MAX_BYTES) { resultado.push({ ok: false, texto: `${f.name}: pesa ${fmtTam(f.size)} (máximo ${MAX_MB} MB)` }); continue; }
      if (f.size === 0) { resultado.push({ ok: false, texto: `${f.name}: el archivo está vacío` }); continue; }
      const ruta = `${crypto.randomUUID()}.${ext}`;
      const { error: eUp } = await supabase.storage.from(BUCKET).upload(ruta, f, { contentType: info.mime, upsert: false });
      if (eUp) { resultado.push({ ok: false, texto: `${f.name}: ${eUp.message}` }); continue; }
      const { error: eIns } = await supabase.from("archivos").insert({
        ruta, nombre: f.name, tipo: info.tipo, mime: info.mime, tamano: f.size,
        nota: nota.trim() || null, subido_por: miEmail, subido_nombre: user.nombre || miEmail,
      });
      if (eIns) {
        await supabase.storage.from(BUCKET).remove([ruta]);   // no dejar archivos huérfanos
        resultado.push({ ok: false, texto: `${f.name}: ${eIns.message}` });
        continue;
      }
      resultado.push({ ok: true, texto: `${f.name} subido` });
    }
    setMensajes(resultado);
    setSubiendo(false);
    if (inputRef.current) inputRef.current.value = "";
    if (resultado.some(r => r.ok)) { setNota(""); await cargar(); }
  };

  const enlace = async (item, opciones) => {
    const { data, error: e } = await supabase.storage.from(BUCKET).createSignedUrl(item.ruta, 300, opciones);
    if (e || !data?.signedUrl) { setMensajes([{ ok: false, texto: `${item.nombre}: no se pudo generar el enlace (${e?.message || "sin acceso"})` }]); return null; }
    return data.signedUrl;
  };

  const descargar = async (item) => {
    setOcupado(item.id);
    const url = await enlace(item, { download: item.nombre });
    setOcupado(null);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = item.nombre; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  };

  const ver = async (item) => {
    setOcupado(item.id);
    const url = await enlace(item);
    if (!url) { setOcupado(null); return; }
    let texto = null;
    if (item.tipo === "texto") {
      try {
        const r = await fetch(url);
        const t = await r.text();
        texto = t.length > 100000 ? t.slice(0, 100000) + "\n\n… (se muestra solo el comienzo; descarga el archivo para verlo completo)" : t;
      } catch { texto = "No se pudo leer el contenido."; }
    }
    setOcupado(null);
    setVista({ item, url, texto });
  };

  const eliminar = async () => {
    const item = aBorrar;
    setOcupado(item.id);
    // 1) el archivo; 2) el registro (si falla el 1º, no se toca el registro)
    const { data, error: e1 } = await supabase.storage.from(BUCKET).remove([item.ruta]);
    if (e1 || !data || data.length === 0) {
      setOcupado(null); setABorrar(null);
      setMensajes([{ ok: false, texto: `No se pudo eliminar ${item.nombre}${e1 ? `: ${e1.message}` : " (sin permiso)"}` }]);
      return;
    }
    const { error: e2 } = await supabase.from("archivos").delete().eq("id", item.id);
    setOcupado(null); setABorrar(null);
    if (e2) setMensajes([{ ok: false, texto: `El archivo se borró pero no su registro: ${e2.message}` }]);
    else setMensajes([{ ok: true, texto: `${item.nombre} eliminado` }]);
    await cargar();
  };

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter(a => (filtro === "todos" || a.tipo === filtro) &&
      (!q || `${a.nombre} ${a.nota || ""} ${a.subido_nombre || ""}`.toLowerCase().includes(q)));
  }, [items, busqueda, filtro]);

  const totalBytes = items.reduce((s, a) => s + (a.tamano || 0), 0);
  const puedeBorrar = (a) => esAdmin || a.subido_por === miEmail;

  const chip = (activo) => ({
    border: `1px solid ${activo ? PALETTE.accent : PALETTE.border}`, background: activo ? PALETTE.accent : PALETTE.card,
    color: activo ? "white" : PALETTE.text, borderRadius: 20, padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
  });

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ margin: 0, color: PALETTE.text, fontSize: 24, fontWeight: 800 }}>Archivos</h1>
        <p style={{ margin: "4px 0 0", color: PALETTE.muted, fontSize: 13 }}>
          Espacio privado para administradores y directivos · textos, imágenes, audios y documentos de hasta {MAX_MB} MB.
          {items.length > 0 && <> · {items.length} {items.length === 1 ? "archivo" : "archivos"} ({fmtTam(totalBytes)})</>}
        </p>
      </div>

      {error && (
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: PALETTE.red, borderRadius: 12, padding: 14, fontSize: 14, marginBottom: 16 }}>{error}</div>
      )}

      {/* Zona de subida */}
      {!error && (
        <div
          onDragOver={e => { e.preventDefault(); setArrastrando(true); }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={e => { e.preventDefault(); setArrastrando(false); subir(e.dataTransfer.files); }}
          style={{ border: `2px dashed ${arrastrando ? PALETTE.accent : PALETTE.border}`, background: arrastrando ? "#eff6ff" : PALETTE.card, borderRadius: 16, padding: 20, marginBottom: 16, textAlign: "center" }}>
          <div style={{ fontSize: 28, marginBottom: 6 }}>📤</div>
          <div style={{ color: PALETTE.text, fontWeight: 700, fontSize: 15 }}>{subiendo ? "Subiendo…" : "Arrastra archivos aquí o elígelos desde tu equipo"}</div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
            <div style={{ width: 260, maxWidth: "100%" }}>
              <Input value={nota} onChange={e => setNota(e.target.value)} placeholder="Nota opcional (ej: audio reunión)" maxLength={120} />
            </div>
            <Btn onClick={() => !subiendo && inputRef.current?.click()}>{subiendo ? "Subiendo…" : "＋ Subir archivos"}</Btn>
          </div>
          <input ref={inputRef} type="file" multiple accept={ACCEPT} style={{ display: "none" }} onChange={e => subir(e.target.files)} />
        </div>
      )}

      {mensajes.length > 0 && (
        <div style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 6 }}>
          {mensajes.map((m, i) => (
            <div key={i} style={{ background: m.ok ? "#f0fdf4" : "#fef2f2", border: `1px solid ${m.ok ? "#bbf7d0" : "#fecaca"}`, color: m.ok ? PALETTE.green : PALETTE.red, borderRadius: 10, padding: "8px 12px", fontSize: 13 }}>
              {m.ok ? "✓ " : "✗ "}{m.texto}
            </div>
          ))}
        </div>
      )}

      {/* Filtros */}
      {items.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
          <div style={{ width: 240, maxWidth: "100%" }}><Input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre o nota…" /></div>
          <button style={chip(filtro === "todos")} onClick={() => setFiltro("todos")}>Todos</button>
          {Object.entries(TIPOS).map(([k, t]) => (
            <button key={k} style={chip(filtro === k)} onClick={() => setFiltro(k)}>{t.icono} {t.label}</button>
          ))}
        </div>
      )}

      {/* Lista */}
      {cargando ? (
        <div style={{ color: PALETTE.muted, padding: 24, textAlign: "center" }}>Cargando archivos…</div>
      ) : !error && items.length === 0 ? (
        <div style={{ color: PALETTE.muted, padding: 32, textAlign: "center", background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14 }}>Aún no hay archivos. Sube el primero con el botón de arriba.</div>
      ) : (
        <div style={{ background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 14, overflow: "hidden" }}>
          {visibles.length === 0 && <div style={{ color: PALETTE.muted, padding: 24, textAlign: "center" }}>Ningún archivo coincide con el filtro.</div>}
          {visibles.map((a, i) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", flexWrap: "wrap", borderBottom: i < visibles.length - 1 ? `1px solid ${PALETTE.border}` : "none" }}>
              <div style={{ width: 48, height: 48, borderRadius: 10, background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, overflow: "hidden", flexShrink: 0 }}>
                {a.tipo === "imagen" && miniaturas[a.ruta]
                  ? <img src={miniaturas[a.ruta]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : (TIPOS[a.tipo]?.icono || "📄")}
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ color: PALETTE.text, fontWeight: 700, fontSize: 14, wordBreak: "break-word" }}>{a.nombre}</div>
                {a.nota && <div style={{ color: PALETTE.text, fontSize: 13, marginTop: 2 }}>{a.nota}</div>}
                <div style={{ color: PALETTE.muted, fontSize: 12, marginTop: 2 }}>
                  {fmtTam(a.tamano)} · {fmtFecha(a.subido_en)} · {a.subido_nombre || a.subido_por}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {["imagen", "audio", "texto"].includes(a.tipo) || a.mime === "application/pdf"
                  ? <Btn small variant="ghost" onClick={() => ver(a)}>{a.tipo === "audio" ? "▶ Escuchar" : "👁 Ver"}</Btn> : null}
                <Btn small onClick={() => descargar(a)}>{ocupado === a.id ? "…" : "⬇ Descargar"}</Btn>
                {puedeBorrar(a) && <Btn small variant="ghost" onClick={() => setABorrar(a)} style={{ color: PALETTE.red }}>🗑</Btn>}
              </div>
            </div>
          ))}
        </div>
      )}

      {vista && (
        <Modal title={vista.item.nombre} onClose={() => setVista(null)} wide>
          {vista.item.tipo === "imagen" && <img src={vista.url} alt={vista.item.nombre} style={{ maxWidth: "100%", maxHeight: "70vh", display: "block", margin: "0 auto", borderRadius: 8 }} />}
          {vista.item.tipo === "audio" && <audio src={vista.url} controls autoPlay style={{ width: "100%" }} />}
          {vista.item.tipo === "texto" && <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", background: PALETTE.bg, border: `1px solid ${PALETTE.border}`, borderRadius: 8, padding: 14, fontSize: 13, color: PALETTE.text, maxHeight: "60vh", overflow: "auto", margin: 0 }}>{vista.texto}</pre>}
          {vista.item.mime === "application/pdf" && <iframe title={vista.item.nombre} src={vista.url} style={{ width: "100%", height: "70vh", border: `1px solid ${PALETTE.border}`, borderRadius: 8 }} />}
          <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
            <Btn onClick={() => descargar(vista.item)}>⬇ Descargar</Btn>
          </div>
        </Modal>
      )}

      {aBorrar && (
        <Modal title="Eliminar archivo" onClose={() => setABorrar(null)}>
          <p style={{ color: PALETTE.text, fontSize: 14, marginTop: 0 }}>¿Eliminar <strong>{aBorrar.nombre}</strong>? Se borra definitivamente y no se puede recuperar.</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <Btn variant="ghost" onClick={() => setABorrar(null)}>Cancelar</Btn>
            <Btn onClick={eliminar} style={{ background: PALETTE.red }}>{ocupado === aBorrar.id ? "Eliminando…" : "Sí, eliminar"}</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
