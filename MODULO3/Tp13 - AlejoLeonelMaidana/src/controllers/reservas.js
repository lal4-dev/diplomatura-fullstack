const { leerCriterios } = require("../services/criterios-reservas");
const { URLSearchParams } = require("node:url");

/* el controlador recibe la peticion HTTP(req) y coordina el servicio emitiendo la
  respuesta http correspondiente(res), ya sea renderizando las vistas html o
  enviando JSON. */

function crearControladorReservas(servicio) {
  /* esta funcion muestra la pagina de inicio pasando como parametro el titulo,
  las salas permitidas y la cantidad total de reservas. */
  async function mostrarInicio(req, res) {
    const totalReservas = await servicio.contar();
    res.render("inicio", {
      titulo: "Inicio",
      salasPermitidas: servicio.salasPermitidas,
      totalReservas,
    });
  }

  /* esta funcion muestra el estado del servicio en formato JSON.
  en caso de error  */
  async function mostrarEstado(req, res) {
    res.json({
      servicio: "activo",
      reservas: await servicio.contar(),
      solicitudId: res.locals.solicitudId,
    });
  }

  /* Muestra el listado web paginado aplicando los criterios recibidos en req.query.
  Construye un helper local (enlacePagina) para que los enlaces de paginación
  cambien solo el número de página sin perder búsqueda, filtro, orden ni límite. */
  async function listar(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);

    // Genera una URL segura conservando los criterios propios de esta petición.
    function enlacePagina(pagina) {
      const parametros = new URLSearchParams({
        q: criterios.q,
        sala: criterios.sala,
        orden: criterios.orden,
        limite: String(criterios.limite),
        pagina: String(pagina),
      });
      return `/reservas?${parametros.toString()}`;
    }

    res.render("reservas/lista", {
      titulo: "Listado de reservas",
      reservas: resultado.datos,
      criterios,
      resultado,
      enlacePagina,
      salasPermitidas: servicio.salasPermitidas,
    });
  }

  /* Atiende GET /api/reservas/consulta compartiendo exactamente los mismos criterios
     y el mismo servicio de búsqueda que la web, pero devolviendo JSON. */
  async function consultarApi(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);
    res.json(resultado);
  }

  /* esta funcion muestra el formulario de nueva reserva renderizando la vista 
  "reservas/nueva" y pasando como parametro un objeto con el titulo, 
  un mensaje de error nulo, un objeto de valores vacio y las listas de salas 
  y turnos permitidos. */
  async function mostrarFormulario(req, res) {
    res.render("reservas/nueva", {
      titulo: "Nueva reserva",
      error: null,
      valores: {},
      salasPermitidas: servicio.salasPermitidas,
      turnosPermitidos: servicio.turnosPermitidos,
    });
  }

  /* esta funcion muestra el detalle de una reserva especifica, obteniendo el 
  identificador de la reserva de los parametros de la peticion HTTP.
  en caso de no encontrar la reserva se muestra un mensaje de error.*/
  async function mostrarDetalle(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe una reserva con ese identificador.",
      });
    }

    return res.render("reservas/detalle", {
      titulo: `Detalle de reserva #${reserva.id}`,
      reserva,
    });
  }

  /* esta funcion crea una reserva a partir de los datos validados en el middleware
  y redirige al listado de reservas. */
  async function crear(req, res) {
    await servicio.crear(req.reservaValidada);
    res.redirect("/reservas");
  }

  /* Muestra el formulario de edición precargado con los 7 campos actuales de la reserva.
   Es una operación de solo lectura (GET). */
  async function mostrarEdicion(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva que querés editar.",
      });
    }

    return res.render("reservas/editar", {
      titulo: "Editar reserva",
      error: null,
      id: reserva.id,
      valores: { ...reserva, personas: String(reserva.personas) },
      salasPermitidas: servicio.salasPermitidas,
      turnosPermitidos: servicio.turnosPermitidos,
    });
  }

  /* Procesa el POST de edición por reemplazo completo reutilizando servicio.reemplazar. */
  async function guardarEdicion(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }

    const datos = req.body ?? {};
    const valores = {
      estudiante: typeof datos.estudiante === "string" ? datos.estudiante : "",
      email: typeof datos.email === "string" ? datos.email : "",
      sala: typeof datos.sala === "string" ? datos.sala : "",
      fecha: typeof datos.fecha === "string" ? datos.fecha : "",
      turno: typeof datos.turno === "string" ? datos.turno : "",
      personas: typeof datos.personas === "string" ? datos.personas : "",
      estado: typeof datos.estado === "string" ? datos.estado : "",
    };

    const permitidos = [
      "estudiante",
      "email",
      "sala",
      "fecha",
      "turno",
      "personas",
      "estado",
    ];
    let hayCamposExtra = false;
    for (const campo of Object.keys(datos)) {
      if (!permitidos.includes(campo)) hayCamposExtra = true;
    }

    const personas =
      valores.personas.trim() === "" ? NaN : Number(valores.personas);
    const estadoValido =
      valores.estado === "pendiente" || valores.estado === "confirmada";

    if (
      hayCamposExtra ||
      !valores.estudiante.trim() ||
      !valores.email.trim() ||
      !valores.email.trim().includes("@") ||
      !servicio.salasPermitidas.includes(valores.sala) ||
      !valores.fecha.trim() ||
      !servicio.turnosPermitidos.includes(valores.turno) ||
      !Number.isFinite(personas) ||
      !Number.isInteger(personas) ||
      personas < 1 ||
      personas > 6 ||
      !estadoValido
    ) {
      return res.status(400).render("reservas/editar", {
        titulo: "Editar reserva",
        error:
          "Revisá los datos: completá los campos obligatorios, un email con @, sala y turno válidos, personas entre 1 y 6 y el estado.",
        id: reserva.id,
        valores,
        salasPermitidas: servicio.salasPermitidas,
        turnosPermitidos: servicio.turnosPermitidos,
      });
    }

    // Guardamos el contexto de edición en res.locals para que el manejador de errores
    // sepa que estábamos editando si Mongoose lanza un ValidationError.
    res.locals.formularioEdicion = {
      id: reserva.id,
      valores,
      salasPermitidas: servicio.salasPermitidas,
      turnosPermitidos: servicio.turnosPermitidos,
    };

    const reemplazo = {
      estudiante: valores.estudiante.trim(),
      email: valores.email.trim(),
      sala: valores.sala,
      fecha: valores.fecha.trim(),
      turno: valores.turno,
      personas,
      estado: valores.estado,
    };

    const actualizada = await servicio.reemplazar(reserva.id, reemplazo);
    if (!actualizada) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }

    return res.redirect(303, `/reservas/${actualizada.id}`);
  }

  /* Muestra el formulario parcial para cambiar únicamente el estado de la reserva (GET). */
  async function mostrarCambioParcial(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se guardaron cambios.",
      });
    }

    return res.render("reservas/estado", {
      titulo: "Cambiar estado",
      error: null,
      id: reserva.id,
      valores: { estado: reserva.estado },
    });
  }

  /* Procesa el POST parcial aceptando únicamente el campo estado y reutilizando servicio.actualizar. */
  async function guardarCambioParcial(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se guardaron cambios.",
      });
    }

    const datos = req.body ?? {};
    const valores = {
      estado: typeof datos.estado === "string" ? datos.estado : "",
    };
    const campoValido =
      valores.estado === "pendiente" || valores.estado === "confirmada";

    if (Object.keys(datos).length !== 1 || !campoValido) {
      return res.status(400).render("reservas/estado", {
        titulo: "Cambiar estado",
        error:
          "Enviá únicamente el campo estado con una opción válida (pendiente o confirmada).",
        id: reserva.id,
        valores,
      });
    }

    res.locals.formularioParcial = { id: reserva.id, valores };
    const cambios = { estado: valores.estado };
    const actualizada = await servicio.actualizar(reserva.id, cambios);

    if (!actualizada) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se guardaron cambios.",
      });
    }

    return res.redirect(303, `/reservas/${actualizada.id}`);
  }

  /* Muestra la pantalla de confirmación de eliminación (GET de solo lectura). */
  async function mostrarEliminacion(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se realizaron cambios.",
      });
    }

    return res.render("reservas/eliminar", {
      titulo: "Confirmar eliminación",
      error: null,
      reserva,
    });
  }

  /* Procesa el POST de eliminación exigiendo únicamente confirmar=si y reutilizando servicio.eliminar. */
  async function eliminarWeb(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se realizaron cambios.",
      });
    }

    const datos = req.body ?? {};
    if (Object.keys(datos).length !== 1 || datos.confirmar !== "si") {
      return res.status(400).render("reservas/eliminar", {
        titulo: "Confirmar eliminación",
        error: "La eliminación requiere confirmar desde este formulario.",
        reserva,
      });
    }

    const eliminado = await servicio.eliminar(reserva.id);
    if (!eliminado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva solicitada. No se realizaron cambios.",
      });
    }

    return res.redirect(303, "/reservas");
  }

  //funciones de api

  /* esta funcion maneja el GET /api/reservas y antes de ir a consultar en MongoDb valida los
  parametros que llegan por query string (sala, orden, pagina y limite) 
  si algo no cumple las reglas corta todo y devuelve un 400*/
  async function listarApi(req, res) {
    //aca esta la lista blanca de parametros: recorremos todo lo que vino en la URL(req.query) y si mandan un parametro desconocido(ej ?select=email), lo rechazamos con 400*/
    const permitidos = ["sala", "orden", "pagina", "limite"];

    for (const campo of Object.keys(req.query)) {
      if (!permitidos.includes(campo)) {
        return res.status(400).json({ error: "Parametro no permitido" });
      }
    }

    //este filtro es opcional: la sala si no viene queda undefined y no filtra. si viene exigimos que sea string y que no este vacio ni lleno de espacios(.trim() === "").
    const sala = req.query.sala;
    if (sala !== undefined) {
      if (typeof sala !== "string" || sala.trim() === "") {
        return res
          .status(400)
          .json({ error: "El parametro sala debe tener contenido" });
      }
    }

    //este filtro opcional: el orden por defecto es estudiante, si viene en la URL, solo aceptamos las 3 opciones cerradas para no pasarle texto que no queramos por ej. ?orden=alejo a Mongo
    let orden = "estudiante";
    if (req.query.orden !== undefined) {
      orden = req.query.orden;
      if (
        orden !== "estudiante" &&
        orden !== "personas-asc" &&
        orden !== "personas-desc"
      ) {
        return res.status(400).json({ error: "Orden no permitido" });
      }
    }

    //este filtro opcional: la pagina por defecto es 1. como todo en la URL llega como texto, primero nos aseguramos de que sea un string, luego que no este vacio ni lleno de espacios, luego lo convertimos a numero y chequeamos que este en el rango 1 y 1000
    let pagina = 1;
    if (req.query.pagina !== undefined) {
      if (
        typeof req.query.pagina !== "string" ||
        req.query.pagina.trim() === ""
      ) {
        return res.status(400).json({ error: "Pagina invalida" });
      }
      pagina = Number(req.query.pagina);
      if (!Number.isInteger(pagina) || pagina < 1 || pagina > 1000) {
        return res
          .status(400)
          .json({ error: "La pagina debe ser un entero entre 1 y 1000" });
      }
    }

    //este fltro es opcional: por defecto devuelve 2 reservas por pagina, tiene las mismas validacion que pagina que sea un texto texto no vacio, luego convertido a numero entrero y en el rango permitido
    let limite = 2;
    if (req.query.limite !== undefined) {
      if (
        typeof req.query.limite !== "string" ||
        req.query.limite.trim() === ""
      ) {
        return res.status(400).json({ error: "Límite inválido." });
      }
      limite = Number(req.query.limite);
      if (!Number.isInteger(limite) || limite < 1 || limite > 20) {
        return res
          .status(400)
          .json({ error: "El límite debe ser un entero entre 1 y 20." });
      }
    }

    //con los 4 valores ya validados y convertidos, delegamos la consulta al servicio y respondemos con el objeto pagina {datos, pagina, limite, total, paginas}
    const resultado = await servicio.consultar(sala, orden, pagina, limite);
    res.json(resultado);
  }

  /*esta funcion obtiene una reserva por id de params. y si no existe lanza error*/
  async function obtenerApi(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }
    res.json(reserva);
  }

  /* esta funcion crea una reserva a partir de los datos validados en el middleware
  y responde con la reserva creada en formato JSON. */
  async function crearApi(req, res) {
    const reserva = await servicio.crear(req.reservaValidada);
    res.location(`/api/reservas/${reserva.id}`).status(201).json(reserva);
  }

  /*esto es parte del DELETE, aca se recibe el id por parametro de ruta y llama a "servicio.eliminar", y aca o devuelve un booleano si es true te da un 204 y es que se borro y por el .end es que no paso devuelve ningun cuerpo, si es false te responde con un 404 por que no se encontro un id*/
  async function eliminarApi(req, res) {
    const eliminado = await servicio.eliminar(req.params.id);
    if (!eliminado) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }
    res.status(204).end();
  }

  /* aca se recibe el id del objeto por parametro, y los cambios validos por body, y luego es llamado por el middleware validarReemplazoReserva, si mongodb no encuentra el id lanza error 404 y si lo encuentra lanza la reserva reemplazada con 200 es decir el json se actualizo*/
  async function reemplazarApi(req, res) {
    const reserva = await servicio.reemplazar(
      req.params.id,
      req.cambiosValidos,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }
    res.status(200).json(reserva);
  }

  /* esta funcion actualiza parcialmente una reserva a partir de los datos validados en el middleware
  y responde con la reserva actualizada en formato JSON. */
  async function actualizarApi(req, res) {
    const reserva = await servicio.actualizar(
      req.params.id,
      req.cambiosValidos,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Reserva no encontrada" });
    }
    res.status(200).json(reserva);
  }

  return {
    mostrarInicio,
    mostrarEstado,
    listar,
    consultarApi,
    mostrarFormulario,
    mostrarDetalle,
    crear,
    mostrarEdicion,
    guardarEdicion,
    mostrarCambioParcial,
    guardarCambioParcial,
    mostrarEliminacion,
    eliminarWeb,
    listarApi,
    obtenerApi,
    crearApi,
    eliminarApi,
    reemplazarApi,
    actualizarApi,
  };
}

module.exports = { crearControladorReservas };
