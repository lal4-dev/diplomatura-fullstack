# TP 13 - Buscar y Consultar Reservas desde la Web y la API

**Autor:** Alejo Leonel Maidana

---

## 1. Instalación y Configuración

- **Requisitos:** Node.js v20+ y MongoDB Atlas Free (base `reservas_salas_u13`, colección `reservas`).
- **Variables de entorno:** crear un archivo `.env` privado (excluido en `.gitignore`) tomando como referencia `.env.example`, sin publicar credenciales ni secretos:

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u13?retryWrites=true&w=majority
```

*(En mi entorno local utilizo `PORT=3005`; las URLs de prueba pueden ejecutarse con el puerto configurado en `.env`).*

- **Instalación, verificación e inicio:**

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env src/index.js
```

---

## 2. Búsqueda frente a Filtro (y Orden / Paginación)

En esta unidad se distinguen cuatro operaciones de solo lectura (`GET`), ejecutadas directamente en MongoDB (sin traer toda la colección a memoria ni filtrar en el navegador):

| Operación | Parámetro | Comportamiento |
| :--- | :--- | :--- |
| **Búsqueda por texto** | `q` | Coincidencia **parcial** (fragmento literal) sobre `estudiante` usando `$regex` con `$options: "i"` (ignora mayúsculas/minúsculas; conserva tildes). Los caracteres especiales (`+`, `[`, `.*`, `(`, `)`, etc.) se escapan previamente con `escaparTexto` para tratarse como texto literal y no como operadores regex. |
| **Filtro exacto** | `sala` | Coincidencia **exacta** sobre `sala` tras aplicar `.trim()`. No reemplaza a la búsqueda parcial: cuando se envían ambos, MongoDB exige que se cumplan las dos condiciones a la vez. Una sala textual sin coincidencias (ej. `sala=Inexistente`) es una consulta válida que devuelve `200` con `total: 0`. |
| **Ordenamiento** | `orden` | Cambia la posición de los resultados sin alterar los documentos. Traduce opciones conocidas a campos fijos con desempate estable por `_id: 1`. |
| **Paginación** | `pagina` y `limite` | Recorta la porción devuelta con `.skip((pagina - 1) * limite).limit(limite)` luego de filtrar y ordenar. El total se calcula con `countDocuments(filtro)` usando el mismo filtro. |

---

## 3. Criterios Permitidos

Validados y normalizados de forma compartida en `src/services/criterios-reservas.js` (`leerCriterios`) tanto para la web como para la API:

| Criterio | Regla | Valor predeterminado |
| :--- | :--- | :--- |
| `q` | Texto único, `.trim()`, máximo `60` caracteres. Vacío significa sin restricción. | `""` |
| `sala` | Texto único, `.trim()`, máximo `80` caracteres. Vacío significa todas las salas. | `""` |
| `orden` | Valores permitidos: `estudiante`, `personas-asc`, `personas-desc`. Si llega vacío o inventado, se rechaza (`400`). | `"estudiante"` |
| `pagina` | Entero entre `1` y `1000`. Rechaza `0`, negativos, decimales (`1.5`), vacíos o texto no numérico. | `1` |
| `limite` | Entero entre `1` y `20`. Rechaza `0`, negativos, decimales o valores mayores a `20`. | `2` |

- **Protección de entrada:** se rechazan con `400` (`ENTRADA_INVALIDA`) las claves desconocidas (ej. `sort`), los parámetros repetidos (ej. `?q=ana&q=bruno`) y cualquier valor no textual. Nunca se pasa `req.query` ni operadores MongoDB directamente a la base de datos.

---

## 4. Contratos de las Rutas

Ambas entradas comparten `leerCriterios` y `servicio.buscar(criterios)` sin llamadas HTTP internas entre sí.

### Rutas de Consulta (TP 13)
- **`GET /reservas`** *(Web HTML)*: renderiza `views/reservas/lista.ejs` con el formulario `GET` (conservando `q`, `sala`, `orden` y `limite`, sin enviar `pagina` para volver a `1` en cada nueva búsqueda), total de coincidencias, tarjetas de `resultado.datos` y enlaces `Anterior` / `Siguiente` construidos con `URLSearchParams` (conservando los criterios).
- **`GET /api/reservas/consulta`** *(API JSON, declarada antes de `/:id`)*: devuelve siempre un objeto paginado:

```json
{
  "datos": [
    {
      "id": "...",
      "estudiante": "Ana Alba",
      "email": "ana.alba@example.com",
      "sala": "Sala Norte",
      "fecha": "2026-11-18",
      "turno": "Mañana",
      "personas": 1,
      "estado": "pendiente"
    }
  ],
  "pagina": 1,
  "limite": 2,
  "total": 3,
  "paginas": 2
}
```

### Comportamiento ante estados y bordes
| Escenario | HTTP | Respuesta |
| :--- | :---: | :--- |
| Consulta válida con resultados | `200` | Objeto paginado en API / tarjetas + controles de página en web. |
| Consulta válida sin coincidencias (`total: 0`) | `200` | `{ datos: [], pagina, limite, total: 0, paginas: 0 }` en API / aviso "No hay coincidencias" + botón limpiar en web. **No es 404.** |
| Página válida fuera de rango (`total > 0` y `datos: []`) | `200` | Objeto paginado con `datos: []` y `total`/`paginas` reales en API / aviso de página sin resultados + enlace a página 1 conservando criterios en web. |
| Criterio inválido, repetido o desconocido | `400` | JSON `{ "error": "Revisá los datos enviados.", "campos": [] }` en API / página HTML de error seguro con enlace al listado en web. |

### Rutas Heredadas Conservadas
- **Web (HTML):** `GET /`, `GET /reservas/nueva`, `POST /reservas`, `GET /reservas/:id`, `GET/POST /reservas/:id/editar`, `GET/POST /reservas/:id/estado`, `GET/POST /reservas/:id/eliminar`.
- **API (JSON):** `GET /estado`, `GET /api/reservas` (contrato anterior intacto), `GET /api/reservas/:id` (devuelve un documento, no un objeto paginado), `POST /api/reservas`, `PUT /api/reservas/:id`, `PATCH /api/reservas/:id`, `DELETE /api/reservas/:id`.

---

## 5. Datos de Práctica

Con la base `reservas_salas_u13` vacía, se cargaron desde `/reservas/nueva` seis reservas ficticias (todas con fecha `2026-11-18`, turno `Mañana` y estado inicial `pendiente`):

| Estudiante | Email | Sala | Personas |
| :--- | :--- | :--- | :---: |
| `Ana Alba` | `ana.alba@example.com` | `Sala Norte` | `1` |
| `Ana Berta` | `ana.berta@example.com` | `Sala Norte` | `2` |
| `Ana Clara` | `ana.clara@example.com` | `Sala Norte` | `3` |
| `Ana Diana` | `ana.diana@example.com` | `Sala Sur` | `4` |
| `Bruno Ejemplo` | `bruno@example.com` | `Sala Norte` | `2` |
| `Carla (A+B)` | `carla@example.com` | `Sala Sur` | `1` |

---

## 6. Registro de Pruebas y Evidencias Reproducibles

Todas las solicitudes se encuentran listas para ejecutar en la colección **`TP13 - Reservas.postman_collection.json`**, carpeta **`Buscar y consultar reservas (TP13)`** (Body `none`, parámetros en la pestaña `Params`).

| Caso evaluado | URL probada | Resultado verificado |
| :--- | :--- | :--- |
| **Listado inicial sin criterios** | `GET /api/reservas/consulta` y `GET /reservas` | `200` — `total: 6`, `pagina: 1`, `limite: 2`, `paginas: 3`, 2 registros en `datos`. |
| **Misma consulta en Web y API** | `GET /api/reservas/consulta?q=ana&sala=Sala+Norte&orden=personas-asc&pagina=1&limite=2` y su equivalente en `/reservas` | `200` — `total: 3`, `paginas: 2`, devuelve `Ana Alba` (`1`) y `Ana Berta` (`2`) con los mismos `id` en web y API. |
| **Página siguiente conservando criterios** | `GET /reservas?q=ana&sala=Sala+Norte&orden=personas-asc&limite=2&pagina=2` y `GET /api/reservas/consulta?...&pagina=2` | `200` — devuelve `Ana Clara` (`3`) con mismo `total: 3`; los enlaces `Anterior`/`Siguiente` y el formulario mantienen los cuatro criterios. Al cambiar la búsqueda y pulsar `Buscar`, vuelve a `pagina=1`. |
| **Caso literal con signos especiales** | `GET /api/reservas/consulta?q=A%2BB`, `?q=[` y `?q=.*` | `q=A+B` devuelve `200` con 1 ficha (`Carla (A+B)`). `q=[` y `q=.*` devuelven `200` con `total: 0` sin error regex ni comodines. |
| **Sin coincidencias y sala inexistente** | `GET /api/reservas/consulta?q=ZZZsincoincidencias` y `?sala=Inexistente` | `200` — `datos: []`, `total: 0`, `paginas: 0`. La web conserva el formulario y ofrece `Limpiar criterios`. Con `q=` y `sala=` vacíos no restringe (`total: 6`). |
| **Página fuera de rango** | `GET /api/reservas/consulta?q=ana&sala=Sala+Norte&pagina=3&limite=2` y equivalente web | `200` — `datos: []`, `total: 3`, `paginas: 2`. La web informa que la página no tiene resultados y ofrece `Volver a la primera página` conservando los criterios. |
| **Errores de entrada (`400`)** | `?pagina=0`, `?pagina=1.5`, `?limite=21`, `?orden=inventado`, `?orden=`, `?q=ana&q=bruno`, `?sort=personas` | `400` — JSON `{ "error": "Revisá los datos enviados.", "campos": [] }` en API y HTML `400` seguro en web. Al corregir la consulta se recupera con `200`. |
| **Continuidad del CRUD y rutas heredadas** | `GET /api/reservas`, `GET /api/reservas/:id` y ciclo completo (alta, edición completa, cambio parcial de estado y eliminación con confirmación) sobre una 7.ª reserva descartable | Las rutas heredadas conservan sus contratos previos; las escrituras se reflejan en web y API; tras borrar el registro descartable se conservan las 6 reservas iniciales y persisten al reiniciar el servidor. |
