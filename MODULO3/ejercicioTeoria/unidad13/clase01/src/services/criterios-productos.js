/* Helper de la capa de servicios encargado de leer, validar y normalizar los
   criterios de consulta que llegan por URL (req.query). Al centralizarlo acá,
   la web y la API aplican exactamente las mismas reglas sin duplicar código. */

function leerCriterios(query) {
  // Paso 1: lista blanca de parámetros permitidos en la URL (ahora incluye paginación).
  const permitidos = ["q", "categoria", "orden", "pagina", "limite"];

  // Paso 2: revisamos solo las claves que llegaron para bloquear campos inventados
  // o parámetros repetidos (ej: ?pagina=1&pagina=2, que Express convierte en arreglo).
  for (const campo of Object.keys(query)) {
    if (!permitidos.includes(campo)) {
      const error = new Error("Parámetro no permitido.");
      // Usamos ENTRADA_INVALIDA para que el middleware de errores responda 400 (HTML o JSON).
      error.codigo = "ENTRADA_INVALIDA";
      throw error;
    }
    if (typeof query[campo] !== "string") {
      const error = new Error("Enviá un solo texto por parámetro.");
      error.codigo = "ENTRADA_INVALIDA";
      throw error;
    }
  }

  // Paso 3: normalizamos textos y orden. q y categoria vacíos significan "sin restricción".
  const q = (query.q ?? "").trim();
  const categoria = (query.categoria ?? "").trim();
  const orden = query.orden ?? "nombre";

  // Paso 4: límites explícitos de longitud y validación de orden permitido.
  if (q.length > 60 || categoria.length > 80) {
    const error = new Error("Criterio demasiado largo.");
    error.codigo = "ENTRADA_INVALIDA";
    throw error;
  }

  if (!["nombre", "precio-asc", "precio-desc"].includes(orden)) {
    const error = new Error("Orden no permitido.");
    error.codigo = "ENTRADA_INVALIDA";
    throw error;
  }

  // Paso 5: interpretamos pagina y limite como enteros positivos dentro de rangos controlados.
  // Si no llegan en la URL, aplicamos los valores por defecto (página 1, límite 2).
  let pagina = 1;
  if (query.pagina !== undefined) {
    pagina = Number(query.pagina);
    if (!Number.isInteger(pagina) || pagina < 1 || pagina > 1000) {
      const error = new Error("Página fuera de rango.");
      error.codigo = "ENTRADA_INVALIDA";
      throw error;
    }
  }

  let limite = 2;
  if (query.limite !== undefined) {
    limite = Number(query.limite);
    if (!Number.isInteger(limite) || limite < 1 || limite > 20) {
      const error = new Error("Límite fuera de rango.");
      error.codigo = "ENTRADA_INVALIDA";
      throw error;
    }
  }

  // Devolvemos los cinco criterios normalizados y seguros.
  return { q, categoria, orden, pagina, limite };
}

module.exports = { leerCriterios };
