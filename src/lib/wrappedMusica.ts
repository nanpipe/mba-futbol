// ── Música del MBA Wrapped ──────────────────────────────────────────────────
//
// Sintetizada en vivo con Web Audio: un dembow (el ritmo del reggaetón) con
// bajo, acordes y una melodía en loop. No hay archivo de audio: cero peso,
// cero licencias que revisar, y nada que bajar en la cancha con mala señal.
//
// Los navegadores solo dejan sonar audio después de un toque del usuario, así
// que `arrancar()` se llama DESDE el handler del botón "Dale play".
//
// iPhone: con el interruptor de silencio puesto, Safari calla el audio web.
// Para que suene igual se pide sesión de audio "playback" (Safari 16.4+) y,
// en los que no la tienen, se reproduce en loop un <audio> de silencio, que
// pone al teléfono en modo "reproduciendo medios" (como un video).
// Además iOS puede dejar el contexto "interrupted" (llamada, otra app): cada
// toque en la página llama `asegurar()`, que lo revive.
//
// Mezcla pensada para PARLANTE DE CELULAR: no reproducen nada por debajo de
// ~150 Hz, así que el bajo va una octava arriba y el bombo arranca agudo con
// un "click"; si no, en el teléfono solo se oía un hilito.
//
// Programación con "lookahead": cada 25 ms se agendan las notas de los
// próximos 120 ms en el reloj del AudioContext. Con setTimeout por nota el
// ritmo se descuadra apenas el celular se pone lento.

const BPM = 96
const PASO = 60 / BPM / 4          // semicorchea
const ADELANTE = 0.12

// Progresión Am – F – C – G, un compás cada acorde (16 pasos).
const ACORDES: number[][] = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62], // G
]
const BAJO = [45, 41, 36, 43]
// Melodía pentatónica en La menor, 32 pasos (2 compases), se repite.
// null = silencio.
const MELODIA: (number | null)[] = [
  76, null, 72, null, 74, 76, null, 79, null, 76, null, 74, 72, null, 69, null,
  72, null, 74, null, 76, null, 79, 81, null, 79, 76, null, 74, null, 72, null,
]

const VOLUMEN = 0.85

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)


export class MusicaWrapped {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private ruido: AudioBuffer | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private proximo = 0
  private paso = 0
  private silencio = false
  private mudo: HTMLAudioElement | null = null
  private salida: DynamicsCompressorNode | null = null
  private grabacion: MediaStreamAudioDestinationNode | null = null

  /** Llamar desde un toque del usuario. Devuelve false si el navegador no tiene audio. */
  arrancar(): boolean {
    if (this.timer) return true
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return false
    this.desbloquearIOS()
    if (!this.ctx) {
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.silencio ? 0 : VOLUMEN
      // Un compresor suave para que el bombo no sature los parlantes del celular.
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -16
      comp.ratio.value = 6
      comp.attack.value = 0.003
      comp.release.value = 0.15
      this.master.connect(comp).connect(this.ctx.destination)
      this.salida = comp
      const n = this.ctx.sampleRate
      this.ruido = this.ctx.createBuffer(1, n, n)
      const d = this.ruido.getChannelData(0)
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    }
    void this.ctx.resume()
    this.proximo = this.ctx.currentTime + 0.08
    this.timer = setInterval(() => this.agendar(), 25)
    return true
  }

  detener() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    void this.ctx?.suspend()
    this.mudo?.pause()
  }

  /** La misma música como pista de audio, para grabar el video. null si no hay. */
  flujoParaGrabar(): MediaStream | null {
    if (!this.ctx || !this.salida || typeof this.ctx.createMediaStreamDestination !== 'function') return null
    if (!this.grabacion) {
      this.grabacion = this.ctx.createMediaStreamDestination()
      this.salida.connect(this.grabacion)
    }
    return this.grabacion.stream
  }

  /** Llamar en cada toque: revive el audio si iOS lo dejó suspendido/interrumpido. */
  asegurar() {
    if (!this.timer || !this.ctx) return
    if (this.ctx.state !== 'running') {
      void this.ctx.resume()
      this.proximo = this.ctx.currentTime + 0.05
    }
    if (this.mudo?.paused) void this.mudo.play().catch(() => {})
  }

  private desbloquearIOS() {
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } }
      if (nav.audioSession) nav.audioSession.type = 'playback'
    } catch { /* no soportado */ }
    try {
      if (!this.mudo) {
        this.mudo = document.createElement('audio')
        // Archivo propio (public/): la CSP no deja cargar audio desde data: ni blob:.
        this.mudo.src = '/wrapped-silencio.wav'
        this.mudo.loop = true
        this.mudo.setAttribute('playsinline', '')
        this.mudo.setAttribute('x-webkit-airplay', 'deny')
        this.mudo.preload = 'auto'
      }
      void this.mudo.play().catch(() => {})
    } catch { /* sin <audio>: queda solo Web Audio */ }
  }

  /** Pausa sin perder el lugar (p. ej. con la app en segundo plano). */
  pausar() { if (this.timer) { clearInterval(this.timer); this.timer = null; void this.ctx?.suspend(); this.mudo?.pause() } }
  reanudar() { if (!this.timer && this.ctx) this.arrancar() }

  silenciar(si: boolean) {
    this.silencio = si
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(si ? 0 : VOLUMEN, this.ctx.currentTime, 0.05)
  }

  /** "Whoosh" al pasar de historia. */
  whoosh() {
    if (!this.ctx || !this.master || !this.ruido || this.silencio || !this.timer) return
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.ruido
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'; f.Q.value = 1.2
    f.frequency.setValueAtTime(400, t)
    f.frequency.exponentialRampToValueAtTime(5000, t + 0.25)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.06)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
    src.connect(f).connect(g).connect(this.master)
    src.start(t); src.stop(t + 0.32)
  }

  private agendar() {
    if (!this.ctx) return
    while (this.proximo < this.ctx.currentTime + ADELANTE) {
      this.nota(this.paso, this.proximo)
      this.proximo += PASO
      this.paso = (this.paso + 1) % 64   // 4 compases
    }
  }

  private nota(paso: number, t: number) {
    const enCompas = paso % 16
    const compas = Math.floor(paso / 16)
    const enDos = paso % 8
    // Dembow: bombo en cada negra; caja en el "a" del 1 y el "y" del 2.
    if (enCompas % 4 === 0) this.bombo(t)
    if (enDos === 3 || enDos === 6) this.caja(t)
    if (paso % 2 === 1) this.hihat(t, enCompas % 4 === 2 ? 0.09 : 0.05)
    // Bajo: raíz en el 1, la quinta en el "y" del 2, y de vuelta.
    if (enCompas === 0 || enCompas === 6 || enCompas === 8 || enCompas === 14) {
      const raiz = BAJO[compas]
      this.tono(hz((enCompas === 6 || enCompas === 14 ? raiz + 7 : raiz) + 12), t, PASO * 1.8, 'sawtooth', 0.26, 1400)
    }
    // Acordes en contratiempo, cortos (estilo "stab").
    if (enCompas === 2 || enCompas === 7 || enCompas === 10 || enCompas === 15) {
      for (const m of ACORDES[compas]) this.tono(hz(m), t, PASO * 0.9, 'square', 0.07, 2600)
    }
    const mel = MELODIA[paso % 32]
    if (mel != null && compas % 2 === 1) this.tono(hz(mel), t, PASO * 1.6, 'square', 0.13, 3200)
  }

  private tono(f: number, t: number, dur: number, tipo: OscillatorType, vol: number, corte: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter()
    o.type = tipo; o.frequency.value = f
    lp.type = 'lowpass'; lp.frequency.value = corte
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(lp).connect(g).connect(this.master!)
    o.start(t); o.stop(t + dur + 0.02)
  }

  private bombo(t: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.setValueAtTime(260, t)
    o.frequency.exponentialRampToValueAtTime(70, t + 0.1)
    g.gain.setValueAtTime(0.9, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    o.connect(g).connect(this.master!)
    o.start(t); o.stop(t + 0.22)
    // "Click" del golpe: es lo que el parlante del celular sí deja oír.
    this.golpeRuido(t, 0.4, 0.025, 'bandpass', 3000)
  }

  private golpeRuido(t: number, vol: number, dur: number, tipo: BiquadFilterType, f: number) {
    const ctx = this.ctx!, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain()
    src.buffer = this.ruido
    flt.type = tipo; flt.frequency.value = f
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(flt).connect(g).connect(this.master!)
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02)
  }

  private caja(t: number) { this.golpeRuido(t, 0.35, 0.14, 'bandpass', 1800); this.tono(190, t, 0.08, 'triangle', 0.15, 3000) }
  private hihat(t: number, vol: number) { this.golpeRuido(t, vol, 0.04, 'highpass', 7000) }
}
