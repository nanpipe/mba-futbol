---
name: seguridad
description: Lista de seguridad de esta app. Usar SIEMPRE antes de dar por terminado un cambio en src/app/api, src/lib, supabase/, scripts/aislamiento, dependencias o next.config.js, y antes de cada push.
---

# Seguridad: qué revisar en cada cambio

El riesgo grande de esta app es que un club vea o toque datos de otro. El
servidor usa la llave de servicio, que **se salta RLS**: la única barrera es el
código de la ruta.

## Al escribir una ruta o una acción
1. **Quién es:** `miembroActual(req, { rol? })`. Nunca leer el rol, el club o el jugador del body.
2. **De qué club:** toda consulta con `createAdminClient()` lleva `.eq('club_id', clubId)`, o antes se comprobó que ese id es del club. Un id ajeno responde 404.
3. **Módulo:** si pertenece a una función que se apaga, la ruta también la mira (`moduloActivoClub`). Esconder el botón no basta; la lista completa está en `CLAUDE.md`, «Funciones que se apagan».
4. **Entradas:** `isUUID`, `isString(min, max)`, listas de valores permitidos. Nada del body pasa entero a un `insert` o `update`.
5. **Errores:** `safeError(error)`, nunca `error.message`.
6. **Respuesta mínima:** ni correo, ni IP, ni motivo de suspensión, ni `votante_id`. El voto es anónimo también para los admins, y con pocos votantes los totales delatan.
7. **Si manda correo, push o adivina claves:** límite por IP **y** por cuenta o destinatario (`isRateLimited`), y que repetir la llamada no reenvíe (marcar primero, enviar después).
8. **Cupos o topes:** dos peticiones a la vez pasan el mismo conteo. Volver a contar después de escribir.

## Al tocar la base
- Tabla nueva: RLS prendido y sin permisos para el navegador, salvo que una pantalla la lea. Desde `20261231_permisos.sql` nace cerrada.
- Columna nueva en `profiles` o `invitados` que lea el navegador: `GRANT SELECT (columna) ... TO authenticated`. Si es un dato privado, no se da: se sirve por una ruta.
- Función `SECURITY DEFINER`: `SET search_path = public` y `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`.
- Agregarla también al final de `supabase/staging/esquema.sql`: con eso corren las pruebas.

## Antes de subir
Las pruebas largas van a la vez, en segundo plano:

- `node scripts/aislamiento/correr.mjs` → tiene que decir `PASA: 0 fugas, 0 fallos`. **Ruta o acción nueva = caso nuevo en `casos.mjs`**; regla nueva = un `paso(...)` en `correr.mjs`.
- `npm run check:secrets -- --prueba` y el hook al hacer commit. Nunca `--no-verify`.
- `npm audit --omit=dev` si cambió `package.json`, o si hace un mes que nadie lo mira. Nada de `--force` sin leer qué cambia.
- Nada que cargue código de otro dominio en el navegador. Si hay que abrir la CSP de `next.config.js`, se conversa primero.

## Si aparece un hueco
Este repositorio es **público**: primero se arregla, después se cuenta, y sin
instrucciones para explotarlo. Una llave que se filtró se cambia; borrarla del
archivo no la borra de la historia de git.
