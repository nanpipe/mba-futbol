'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { cargarMiembro } from '@/lib/miembroCliente'
import { useClub } from '@/hooks/useClub'
import { moduloActivo, type ModuloKey } from '@/lib/modulos'
import { CuadroIcono, type NombreIcono } from '@/components/Icono'
import { Segmentado } from '@/components/Segmentado'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { ErrorReintentar } from '@/components/ErrorReintentar'

type Rol = 'player' | 'admin' | 'superadmin'
interface Paso { icono: NombreIcono; titulo: string; texto: string; si?: ModuloKey; no?: ModuloKey }

// La versión corta de docs/perfiles. Si cambia una regla, cambia aquí.
const PASOS: Record<Rol, Paso[]> = {
  player: [
    { icono: 'celular', titulo: 'Instala la app', texto: 'Ábrela desde el icono en tu celular y activa las notificaciones con la campana del inicio. Así te enteras cuando abren las inscripciones.' },
    { icono: 'cancha', titulo: 'Inscríbete', texto: 'Cuando abre la inscripción, toca "Inscribirme" en Partido. Si ya no hay cupo quedas en la espera, y entras solo cuando alguien se sale. Ahí mismo dice por qué quedaste en espera. Ya adentro, puedes agregarlo a tu calendario.' },
    { icono: 'camiseta', titulo: 'Trae tu uniforme', texto: 'Este club pide uniforme propio: sin él vas a la lista de espera. Cuando lo tengas, dile a un admin que te lo marque. En Partido ves qué color llevar.', si: 'usar_uniforme' },
    { icono: 'camiseta', titulo: 'No necesitas uniforme', texto: 'Se juega con los petos que presta la cancha. Si un partido es sin petos, ahí mismo te dice qué color llevar.', no: 'usar_uniforme' },
    { icono: 'baja', titulo: '¿No puedes ir?', texto: 'Suelta el cupo lo antes posible, antes de la hora del partido. El primero de la espera entra y le avisamos.' },
    { icono: 'boleto', titulo: 'Trae a alguien', texto: 'Ya inscrito, agrega invitados. Esperan su turno: los del club van primero, y ellos toman los cupos que queden el día del partido.', si: 'usar_invitados' },
    { icono: 'personas', titulo: 'Mira tu equipo', texto: 'Cuando un admin arma los equipos, en Partido ves la cancha, tu puesto y quién va en la banca.' },
    { icono: 'medalla', titulo: 'Vota al terminar', texto: 'Cuando el admin sube el marcador y la foto te avisamos, y eliges a los mejores. Es anónimo, y cierra a medianoche o cuando voten todos.', si: 'usar_votacion' },
    { icono: 'barras', titulo: 'Tu puntaje', texto: 'Cada año todos empiezan en 2.5. Ganar y los reconocimientos lo suben de a poquito; perder lo baja. En Puntaje están las reglas y un simulador.', si: 'usar_rating' },
    { icono: 'persona', titulo: 'Tu perfil', texto: 'En Yo cambias tu foto, número de camiseta, posiciones, correo y contraseña. En Historia están los partidos que has jugado.' },
  ],
  admin: [
    { icono: 'escudo', titulo: 'Entra al panel', texto: 'Desde el botón "Panel" del inicio. Abajo tienes Partido, Equipos, Jugadores y Club.' },
    { icono: 'personas', titulo: 'Acepta a la gente', texto: 'Quien se registra queda esperando. En Jugadores lo aceptas o lo rechazas.' },
    { icono: 'mas', titulo: 'Crea el partido', texto: 'En Partido pones fecha, hora, cancha, cupos y el color de cada equipo. Puedes repetirlo cada semana, y la inscripción abre sola a su hora.' },
    { icono: 'editar', titulo: 'Ajusta la lista', texto: 'Ahí mismo agregas a alguien, lo pasas a la espera o lo quitas. Si te equivocas, toca "Deshacer".' },
    { icono: 'camiseta', titulo: 'Arma los equipos', texto: 'En Equipos los repartes al azar o uno por uno (con la camiseta o arrastrando); cada quien cae en la posición de su perfil. Eliges la formación y tocas a dos para cambiarlos de puesto. Guarda, y confirma cuando esté listo: ahí les llega el aviso.' },
    { icono: 'trofeo', titulo: 'Cierra el partido', texto: 'Una hora después de empezar, el panel te pregunta si se jugó. Pones el marcador, los goles con sus asistencias y la foto. Al guardar todo, la votación se abre sola.' },
    { icono: 'medalla', titulo: 'Sigue la votación', texto: 'En Club → Partidos jugados ves cuántos votaron y quién falta. Nunca qué votó cada quien.', si: 'usar_votacion' },
    { icono: 'reloj', titulo: 'Lesiones y viajes', texto: 'En la ficha del jugador marcas hasta cuándo está ausente: no le llegan avisos ni le cuentan las faltas.' },
    { icono: 'prohibido', titulo: 'Suspensiones', texto: 'También en la ficha, con motivo y fecha de regreso. Sale de los partidos que vienen y vuelve solo cuando se cumpla.' },
    { icono: 'fondo', titulo: 'El fondo', texto: 'En Club → Fondo anotas lo que entra y lo que se gasta. La app no mueve plata, solo lleva la cuenta.', si: 'usar_fondo' },
    { icono: 'megafono', titulo: 'Manda un aviso', texto: 'En Club, a todos, a los de un partido o a una sola persona.' },
  ],
  superadmin: [
    { icono: 'modulos', titulo: 'Prende solo lo que uses', texto: 'En Club → Configuración → Funciones decides si hay invitados, votación, puntaje, fondo o minitorneos. Lo apagado desaparece y no se borra nada.' },
    { icono: 'escudo', titulo: 'Las reglas de tu club', texto: 'En Reglas propias están las costumbres que no todos tienen: exigir uniforme o que faltar baje el puntaje.' },
    { icono: 'reloj', titulo: 'Cupos y horarios', texto: 'Lo que sale puesto al crear un partido: cupos, hora y cuándo abre la inscripción.' },
    { icono: 'paleta', titulo: 'Nombre y colores', texto: 'Cambia el nombre, la ciudad y los colores. Ves cómo queda antes de guardar.' },
    { icono: 'correo', titulo: 'Ayuda a entrar', texto: 'Si alguien no puede con su contraseña, desde su ficha le mandas el enlace para cambiarla.' },
    { icono: 'borrar', titulo: 'Eliminar a alguien', texto: 'Solo tú puedes, y no tiene vuelta atrás. Casi siempre basta con suspender.' },
    { icono: 'recargar', titulo: 'Recalcular puntajes', texto: 'Solo si cambiaste una regla y quieres que valga hacia atrás. Mueve los números de todos.', si: 'usar_rating' },
  ],
}
const NOMBRE = { player: 'Jugador', admin: 'Admin', superadmin: 'Superadmin' } as const

export default function AyudaPage() {
  const club = useClub()
  const [rol, setRol] = useState<Rol | null>(null)
  const [ver, setVer] = useState<Rol>('player')
  const [fallo, setFallo] = useState(false)

  useEffect(() => {
    cargarMiembro().then(m => {
      if (!m) return
      setRol(m.perfil.role)
      // Desde el panel se llega con #admin.
      if (window.location.hash === '#admin' && m.perfil.role !== 'player') setVer('admin')
    }).catch(() => setFallo(true))
  }, [])

  if (fallo) return <ErrorReintentar />
  if (!rol) return <div style={{ paddingTop: 60 }}><LoadingSpinner text="Cargando..." /></div>

  const roles: Rol[] = rol === 'superadmin' ? ['player', 'admin', 'superadmin'] : rol === 'admin' ? ['player', 'admin'] : ['player']
  const pasos = PASOS[ver].filter(p => (!p.si || moduloActivo(club.settings, p.si)) && (!p.no || !moduloActivo(club.settings, p.no)))

  return (
    <div className="container" style={{ paddingTop: 16, paddingBottom: 60 }}>
      <Link href={ver === 'player' ? '/perfil' : '/admin'} className="btn btn-ghost" style={{ padding: '0 16px', color: 'var(--text)' }}>← {ver === 'player' ? 'Yo' : 'Panel'}</Link>
      <h1 className="titulo" style={{ margin: '20px 0' }}>Cómo funciona</h1>
      {roles.length > 1 && (
        <div style={{ marginBottom: 20 }}>
          <Segmentado label="Para quién" opciones={roles.map(r => [r, NOMBRE[r]] as const)} valor={ver} onChange={setVer} />
        </div>
      )}
      <ol key={ver} className="cascada" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {pasos.map(p => (
          <li key={p.titulo} style={{ display: 'flex', gap: 14, padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
            <CuadroIcono n={p.icono} />
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{p.titulo}</h2>
              <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>{p.texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
