# TP 11 - Reemplazo Completo de Reservas desde la Web

**Autor:** Alejo Leonel Maidana

---

## 1. Instalación y Variables (Sin Secretos)

### Requisitos
- Node.js v20 o superior.
- MongoDB Atlas Free Tier (base `reservas_salas_u11`, colección `reservas`).

### Variables de entorno (`.env.example`)
Crear un archivo `.env` privado (excluido en `.gitignore`) basado en `.env.example`, sin publicar credenciales reales:

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u11?retryWrites=true&w=majority
```

*(En desarrollo local se puede ajustar `PORT`, por ejemplo `3005`, según la configuración de `.env`.)*

### Comandos de instalación, verificación e inicio

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env src/index.js
```

---

## 2. Campos Editables y Reglas de Validación

Tanto la edición web (`POST /reservas/:id/editar`) como el reemplazo por API (`PUT /api/reservas/:id`) trabajan con los **7 campos editables** completos, reutilizando `servicio.reemplazar(id, reemplazo)` (`findOneAndReplace` con `runValidators: true` y `upsert: false`):

| Campo | Tipo en modelo | Reglas de validación |
| :--- | :--- | :--- |
| `estudiante` | `String` | Obligatorio, texto no vacío (se aplica `trim()`). |
| `email` | `String` | Obligatorio, texto no vacío que debe contener `@`. |
| `sala` | `String` | Obligatorio, valor cerrado: `"Sala Norte"`, `"Sala Sur"` o `"Sala Multimedia"`. |
| `fecha` | `String` | Obligatorio, texto no vacío (formato fecha `YYYY-MM-DD`). |
| `turno` | `String` | Obligatorio, valor cerrado: `"Mañana"`, `"Tarde"` o `"Noche"`. |
| `personas` | `Number` | Obligatorio, entero entre `1` y `6`. En el formulario web llega como texto: se verifica que no sea vacío antes de convertir con `Number` y validar finitud, integridad y rango. |
| `estado` | `String` | Obligatorio, valor cerrado: `"pendiente"` o `"confirmada"`. |

- **Rechazo de campos extra:** se rechaza cualquier campo fuera de los 7 permitidos (incluyendo `_id`, `id` u operadores de MongoDB).
- **ID por ruta:** el identificador se toma únicamente de `req.params.id` y se conserva en el reemplazo.

---

## 3. Rutas de Edición Web y API

### Edición Web (HTML)
- **`GET /reservas/:id/editar`** (`mostrarEdicion`): busca la reserva por ID y precarga los 7 campos en `views/reservas/editar.ejs`.
  - ID mal formado: **HTML `400`** (`SOLICITUD NO COMPLETADA`).
  - ID válido ausente: **HTML `404`**.
  - Enlace **Cancelar**: vuelve al detalle `/reservas/:id` sin enviar ni modificar datos.
- **`POST /reservas/:id/editar`** (`guardarEdicion`): valida los 7 campos y reemplaza la reserva mediante `servicio.reemplazar`.
  - Entrada inválida: **HTML `400`** renderizando nuevamente `views/reservas/editar.ejs` con mensaje de error, `id` y los textos ingresados conservados (sin redirigir ni enviar a `reservas/nueva`).
  - Error de validación de Mongoose: guarda el contexto en `res.locals.formularioEdicion` antes de llamar al servicio para que `src/middleware/errores.js` vuelva a renderizar `reservas/editar` con `400` antes de la rama de creación.
  - Guardado exitoso: responde con redirección **`303 See Other`** hacia **`/reservas/:id`**.

### Destino de la redirección `303`
- **Destino elegido:** **`/reservas/:id`** (vista de detalle de la reserva editada, `views/reservas/detalle.ejs`).
- **Por qué se eligió ese destino:** el proyecto ya contaba con la vista de detalle del TP 10 (actualizada para mostrar también `estado` y el botón **Editar reserva**), por lo que redirigir al mismo ID permite verificar de inmediato los 7 campos guardados sin perder contexto.
- **Por qué `303 See Other`:** fuerza al navegador a realizar un `GET /reservas/:id` después del `POST` (patrón Post/Redirect/Get), evitando que al recargar la página (F5) se vuelva a enviar el formulario de edición.

### API JSON (conservada del TP 10)
- **`PUT /api/reservas/:id`**: reemplazo completo JSON con los 7 campos (`200 OK` conservando el mismo `id`, `400` si falta algún campo o es inválido, `404` si no existe).
- **`GET /api/reservas`** (filtro `sala`, `orden`, `pagina`, `limite`), **`GET /api/reservas/:id`**, **`POST /api/reservas`**, **`PATCH /api/reservas/:id`**, **`DELETE /api/reservas/:id`** y **`GET /estado`**.
- **Vistas HTML conservadas:** `/`, `/reservas`, `/reservas/nueva` y `/reservas/:id` (actualizada para mostrar `estado` y el enlace **Editar reserva**).

*(No se implementan PATCH ni DELETE desde HTML ni filtros/paginación en vistas, según el alcance del TP 11.)*

---

## 4. Datos Iniciales y Pruebas Reproducibles

### Datos base (creados desde `/reservas/nueva`)

| Estudiante | Email | Sala | Fecha | Turno | Personas | Estado inicial |
| :--- | :--- | :--- | :--- | :--- | :-: | :--- |
| Ana Ejemplo | `ana@example.com` | Sala Norte | `2026-11-04` | Mañana | 2 | `pendiente` |
| Bruno Ejemplo | `bruno@example.com` | Sala Sur | `2026-11-04` | Tarde | 3 | `pendiente` |

### Colección de Postman
Incluida en el repositorio: **`TP11 - Reservas.postman_collection.json`** (hereda las carpetas del TP 10 y agrega la carpeta **`Edicion web y reemplazo completo (TP11)`**). Configurar la variable de colección `id_real` con el ID de una reserva existente.

| # | Caso | Método y ruta | Estado esperado | Resultado verificado |
| :-: | :--- | :--- | :-: | :--- |
| 42 | Consultar estado actual | `GET /api/reservas/{{id_real}}` | `200` | Devuelve el JSON con el mismo `id` y los 7 campos actualizados. |
| 43 | PUT completo (7 campos) | `PUT /api/reservas/{{id_real}}` | `200` | Actualiza a `personas: 3`, `estado: "pendiente"`, mismo `id`; reflejado al abrir la edición web. |
| 44 | PUT incompleto (sin `estado`) | `PUT /api/reservas/{{id_real}}` | `400` | Rechaza el reemplazo parcial y deja el documento intacto en MongoDB. |
| 45 | Formulario web inválido (`personas=0`) | `POST /reservas/{{id_real}}/editar` (`x-www-form-urlencoded`) | `400` | Devuelve HTML de `Editar reserva` conservando los valores escritos; la base queda intacta. |
| 46 | Campo extra en formulario (`_id`) | `POST /reservas/{{id_real}}/editar` (`x-www-form-urlencoded`) | `400` | Rechaza campos fuera de los 7 permitidos sin modificar la base. |
| 47 | Guardado web válido | `POST /reservas/{{id_real}}/editar` (`x-www-form-urlencoded`, sin seguir redirecciones) | `303` | Header `Location: /reservas/{{id_real}}`; visible luego por `GET /api/reservas/{{id_real}}`. |
| 48 | Abrir edición (ID válido) | `GET /reservas/{{id_real}}/editar` | `200` | HTML del formulario con los 7 campos precargados. |
| 49 | Abrir edición (ID inválido) | `GET /reservas/abc/editar` | `400` | HTML de error con rótulo `SOLICITUD NO COMPLETADA`. |
| 50 | Abrir edición (ID válido ausente) | `GET /reservas/000000000000000000000000/editar` | `404` | HTML de error indicando que la reserva no existe. |

### Pruebas manuales en navegador y persistencia
1. **Abrir edición y cancelar:** desde `/reservas/:id` pulsar **Editar reserva**, modificar campos y pulsar **Cancelar y volver al detalle** → el documento permanece intacto.
2. **Editar desde la web:** cambiar `personas` a `4` y `estado` a `confirmada`, guardar → en DevTools > Network se observa `POST 303` seguido de `GET 200` al detalle del mismo ID; recargar con F5 no reenvía el POST.
3. **Persistencia:** reiniciar el servidor (`Ctrl + C` y `node --env-file=.env src/index.js`) y consultar el mismo ID por web y por API → los cambios persisten sin duplicar altas.
4. **Funcionalidades previas:** creación (`/reservas/nueva`), listado (`/reservas`), detalle (`/reservas/:id`) y consultas de la API continúan funcionando normalmente.
