// Barrera de red: el proceso solo puede hablar con esta máquina. Se carga con
// --require (por NODE_OPTIONS, así la heredan los procesos hijos de Next).
const net = require('net'), dns = require('dns'), fs = require('fs')
const LOCAL = /^(localhost|127(\.\d+){3}|::1?|0\.0\.0\.0|::ffff:127(\.\d+){3})$/i
const anotar = host => {
  if (process.env.BLOQUEOS_LOG) fs.appendFileSync(process.env.BLOQUEOS_LOG, host + '\n')
}
const bloqueo = host => Object.assign(new Error('red bloqueada por la prueba: ' + host), { code: 'ECONNREFUSED' })

const connect = net.Socket.prototype.connect
net.Socket.prototype.connect = function (...args) {
  const a = Array.isArray(args[0]) ? args[0][0] : args[0]
  const o = typeof a === 'object' && a ? a : { port: a, host: typeof args[1] === 'string' ? args[1] : undefined }
  // Sin puerto es un pipe o socket local (IPC de Node).
  if (!o.path && typeof a !== 'string') {
    const host = o.host || 'localhost'
    if (!LOCAL.test(host)) {
      anotar(host)
      process.nextTick(() => this.destroy(bloqueo(host)))
      return this
    }
  }
  return connect.apply(this, args)
}

for (const [obj, nombre] of [[dns, 'lookup'], [dns.promises, 'lookup']]) {
  const original = obj[nombre]
  obj[nombre] = function (host, ...resto) {
    if (LOCAL.test(host)) return original.call(this, host, ...resto)
    anotar(host)
    const cb = resto.at(-1)
    if (typeof cb === 'function') return process.nextTick(cb, bloqueo(host))
    return Promise.reject(bloqueo(host))
  }
}
