# TP 12 - Cambio Parcial y Eliminación de Reservas

**Autor:** Alejo Leonel Maidana

---

## 1. Preparación

- **Requisitos:** Node.js v20+ y MongoDB Atlas Free (base `reservas_salas_u12`, colección `reservas`).
- **Variables de entorno:** crear un `.env` privado (excluido en `.gitignore`) a partir de `.env.example`, sin publicar secretos:

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u12?retryWrites=true&w=majority
```

- **Instalación, verificación e inicio:**

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env src/index.js
```

---

## 2. Campos Admitidos

- **Cambio parcial web (`POST /reservas/:id/estado`):** únicamente `estado` con valor `"pendiente"` o `"confirmada"`. Se rechazan cuerpo vacío, valores inventados, campos extra y campos repetidos. Los otros 6 campos (`estudiante`, `email`, `sala`, `fecha`, `turno`, `personas`) y el `id` se conservan.
- **Eliminación web (`POST /reservas/:id/eliminar`):** únicamente `confirmar` con valor `"si"`. Si falta, viene otro valor, se repite o llegan campos extra, se rechaza sin borrar.
- **Cambio parcial API (`PATCH /api/reservas/:id`):** conserva los campos permitidos previos: `personas` (entero de `1` a `6`) y/o `estado` (`"pendiente"` o `"confirmada"`).
- **Edición completa heredada (`POST /reservas/:id/editar` y `PUT /api/reservas/:id`):** los 7 campos (`estudiante`, `email` con `@`, `sala`, `fecha`, `turno`, `personas` de `1` a `6` y `estado`).

---

## 3. Diferencia entre POST Web y PATCH/DELETE API

Los formularios HTML nativos solo envían `GET` o `POST`; por eso las acciones web entran por `POST` (`/estado` y `/eliminar`) sin usar `method-override`, sin llamar por HTTP a la propia API y sin escribir operaciones de MongoDB en el controlador. Ambas entradas comparten los mismos servicios:

| Operación | Entrada API | Entrada Web | Servicio compartido |
| :--- | :--- | :--- | :--- |
| Cambio parcial | `PATCH /api/reservas/:id` (JSON, `personas` y/o `estado`) | `POST /reservas/:id/estado` (form-urlencoded, solo `estado`) | `servicio.actualizar` |
| Eliminación | `DELETE /api/reservas/:id` (directa, sin pantalla previa) | `POST /reservas/:id/eliminar` (tras pantalla `GET` de confirmación) | `servicio.eliminar` |
| Reemplazo completo | `PUT /api/reservas/:id` (JSON, 7 campos) | `POST /reservas/:id/editar` (form-urlencoded, 7 campos) | `servicio.reemplazar` |

---

## 4. Rutas

### Web (HTML)
- `GET /reservas/:id/estado` — precarga el estado actual en `views/reservas/estado.ejs` (solo lectura).
- `POST /reservas/:id/estado` — guarda solo `estado` mediante `servicio.actualizar`.
- `GET /reservas/:id/eliminar` — muestra `estudiante`, `sala`, `fecha`, `turno` e `id` en `views/reservas/eliminar.ejs` advirtiendo que es permanente (solo lectura).
- `POST /reservas/:id/eliminar` — valida `confirmar=si` y borra mediante `servicio.eliminar`.
- Heredadas: `GET /`, `GET /reservas`, `GET /reservas/nueva`, `POST /reservas`, `GET /reservas/:id`, `GET /reservas/:id/editar`, `POST /reservas/:id/editar`.

### API (JSON)
- `PATCH /api/reservas/:id` — actualización parcial (`personas` y/o `estado`).
- `DELETE /api/reservas/:id` — eliminación física.
- Heredadas: `GET /api/reservas`, `GET /api/reservas/:id`, `POST /api/reservas`, `PUT /api/reservas/:id`, `GET /estado`.

---

## 5. Respuestas

| Operación / Escenario | Estado | Comportamiento |
| :--- | :---: | :--- |
| `GET /reservas/:id/estado` o `/eliminar` válido | `200` | Renderiza el formulario HTML sin modificar datos. |
| `POST /reservas/:id/estado` válido | `303` | Redirige a **`/reservas/:id`** (detalle de la reserva) para aplicar Post/Redirect/Get. |
| `POST /reservas/:id/eliminar` con `confirmar=si` | `303` | Redirige a **`/reservas`** (listado), porque el detalle dejó de existir. |
| `PATCH /api/reservas/:id` válido | `200` | Devuelve el JSON actualizado conservando el mismo `id` y los campos omitidos. |
| `DELETE /api/reservas/:id` válido | `204` | Eliminado sin cuerpo de respuesta. |
| Entrada inválida o ID mal formado | `400` | HTML en la vista correspondiente (conservando `id`, valores y contexto `res.locals.formularioParcial`) o JSON en `/api`. Documento intacto. |
| ID válido ausente (o borrado repetido) | `404` | HTML `no-encontrado` en web o JSON en `/api` sin recrear registros. |

---

## 6. Cómo Repetir las Pruebas

### Datos iniciales
Con la base `reservas_salas_u12` vacía, crear desde `/reservas/nueva`:
1. **Ana Ejemplo** (`ana@example.com`, `Sala Norte`, `2026-11-11`, `Mañana`, `2`).
2. **Bruno Ejemplo** (`bruno@example.com`, `Sala Sur`, `2026-11-11`, `Tarde`, `3`) — para eliminación web.
3. Un tercer registro descartable (ej. `Registro Descartable`) — para `DELETE` API.

### En Postman (`TP12 - Reservas.postman_collection.json`, carpeta `Cambio parcial y eliminacion (TP12)`)
Desactivar *Automatically follow redirects* en los `POST` web para observar `303` y el header `Location` (ya configurado en la colección):
1. **Cambio parcial API:** `GET /api/reservas/ID_ANA` (`200`) → `PATCH` con `{"estado":"confirmada"}` (`200`, 6 campos intactos) → `PATCH` con `{}` y `{"estado":"inventado"}` (`400`, sin cambios).
2. **Cambio parcial web:** `POST /reservas/ID_ANA/estado` (`x-www-form-urlencoded`) con `estado=pendiente` (`303` → `/reservas/ID_ANA`, confirmado por `GET` API) → probar `estado=inventado`, cuerpo vacío, `estado` + `personas=5` y `estado` duplicado (`400` HTML, documento intacto).
3. **Eliminación web:** `GET /reservas/ID_BRUNO/eliminar` (`200`, sin borrar) → `POST` sin filas, `confirmar=no` y `confirmar=si` + campo extra (`400`, Bruno intacto) → `POST` con `confirmar=si` (`303` → `/reservas`) → `GET` API y repetir `POST` (`404`).
4. **Eliminación API:** `DELETE /api/reservas/ID_DESCARTABLE` (`204` sin cuerpo) → repetir `DELETE` (`404`).
5. **IDs:** `GET /reservas/abc/estado` (`400`), `GET /reservas/000000000000000000000000/estado` (`404`).

### En navegador y persistencia
1. Abrir `/reservas/:id/estado` y `/reservas/:id/eliminar`, cancelar/recargar y comprobar que no se guarda ni elimina nada.
2. Reiniciar el servidor (`Ctrl + C` y `node --env-file=.env src/index.js`) y verificar que el cambio en Ana persiste, los registros borrados siguen ausentes y que alta, listado, edición completa de 7 campos y consultas API siguen funcionando.
