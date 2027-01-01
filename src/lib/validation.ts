// ─── Safe error responses ────────────────────────────────────────────────────
// Never expose raw DB/library errors to clients.
const SAFE_MESSAGES: Record<string, string> = {
  'duplicate key value violates unique constraint': 'Ya existe un registro con esos datos.',
  'violates foreign key constraint': 'Referencia inválida.',
  'value too long for type': 'Uno de los campos es demasiado largo.',
  'invalid input syntax for type uuid': 'ID inválido.',
}

export function safeError(err: unknown, fallback = 'Error interno. Intenta de nuevo.'): string {
  if (typeof err === 'string') {
    for (const [pattern, msg] of Object.entries(SAFE_MESSAGES)) {
      if (err.includes(pattern)) return msg
    }
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message: string }).message
    for (const [pattern, safe] of Object.entries(SAFE_MESSAGES)) {
      if (msg.includes(pattern)) return safe
    }
  }
  return fallback
}

// ─── UUID validation ─────────────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUUID(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val)
}

// ─── String validation ───────────────────────────────────────────────────────
export function isString(val: unknown, min = 1, max = 255): val is string {
  return typeof val === 'string' && val.trim().length >= min && val.trim().length <= max
}

/** Line breaks and control characters — never legitimate in a name or label. */
// eslint-disable-next-line no-control-regex
const CONTROL_RE = new RegExp('[\u0000-\u001f\u007f]')

/**
 * A single-line string. Use for anything that ends up inside a prompt, an email
 * subject, or any other line-delimited format, where an embedded newline lets
 * the value escape its field.
 */
export function isSingleLine(val: unknown, min = 1, max = 255): val is string {
  return isString(val, min, max) && !CONTROL_RE.test(val)
}

// ─── Email validation ─────────────────────────────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(val: unknown): val is string {
  return typeof val === 'string' && EMAIL_RE.test(val) && val.length <= 254
}

// ─── Date validation (YYYY-MM-DD) ─────────────────────────────────────────────
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDate(val: unknown): val is string {
  if (typeof val !== 'string' || !DATE_RE.test(val)) return false
  const d = new Date(val + 'T12:00:00')
  // 2026-02-30 se corre a marzo en vez de fallar.
  return !isNaN(d.getTime()) && d.getDate() === Number(val.slice(8))
}

// ─── Integer in range ─────────────────────────────────────────────────────────
export function isIntInRange(val: unknown, min: number, max: number): boolean {
  const n = typeof val === 'string' ? parseInt(val, 10) : Number(val)
  return Number.isInteger(n) && n >= min && n <= max
}

// ─── Internal API secret check ────────────────────────────────────────────────
// Used to protect server-to-server calls (e.g. /api/notify called by other API routes)
// Fails CLOSED: if INTERNAL_API_SECRET is not set, all calls are rejected.
// Set INTERNAL_API_SECRET=dev-secret in .env.local for local development.
export function verifyInternalSecret(req: Request | { headers: { get(k: string): string | null } }): boolean {
  const secret = process.env.INTERNAL_API_SECRET
  if (!secret) return false // fail closed — missing env var blocks all calls
  return req.headers.get('x-internal-secret') === secret
}

/**
 * ¿El error dice que la función SQL no existe? Sirve para publicar código que
 * usa una función nueva antes de que se corra su migración: si no está, se
 * sigue por el camino de antes. PostgREST responde PGRST202 cuando no la
 * encuentra; Postgres directo, 42883.
 */
export function funcionNoExiste(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  return error.code === 'PGRST202' || error.code === '42883' || /could not find the function|function .* does not exist|no existe la función/i.test(error.message ?? '')
}
