// Cursos de ¡Aprendo!: cada curso agrupa sus asignaturas. Las asignaturas de 3° conservan sus ids originales
// (mate, ingles, ciencias…), así los permisos, el historial y el reporte existentes no cambian.
// Las de 4° usan ids propios (ingles4…). Para sumar contenido nuevo: agregar la asignatura aquí, en Aprendo.jsx y en permisos.js.
export const CURSOS = [
  { id: "3b", label: "3° Básico", emoji: "3️⃣", color: "#0ea5e9", desc: "Matemáticas, Lenguaje, Inglés y Ciencias",
    asignaturas: ["mate", "matematicas", "lenguaje", "ingles", "ciencias", "historia", "tecnologia"] },
  { id: "4b", label: "4° Básico", emoji: "4️⃣", color: "#8b5cf6", desc: "Inglés, Historia y Geografía, y más asignaturas próximamente",
    asignaturas: ["ingles4", "mate4", "lenguaje4", "ciencias4", "historia4"] },
];
export const CURSO_DE = (asigId) => CURSOS.find(c => c.asignaturas.includes(asigId))?.id;
