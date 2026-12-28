import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import './globals.css'
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration'
import { PullToRefresh } from '@/components/PullToRefresh'
import { MenuInferior } from '@/components/MenuInferior'
import { getTemaClub } from '@/lib/temaServidor'
import { cssDelTema, derivarTokens, TEMA_DEFAULT } from '@/lib/tema'
import { decodificarNombre } from '@/lib/club'

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers()
  const nombre = decodificarNombre(h.get('x-club-nombre')) ?? 'Fútbol Club'
  return {
    title: nombre,
    description: `Inscripciones y partidos de ${nombre}`,
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const h = await headers()
  const clubNombre = decodificarNombre(h.get('x-club-nombre')) ?? 'Fútbol Club'
  // Colores del club. Viene en el HTML del servidor, así que el primer pintado
  // ya sale con ellos: sin parpadeo, incluso sin JS. Ver lib/tema.ts.
  const tema = await getTemaClub(h.get('x-club-id'))
  const themeColor = derivarTokens(tema ?? TEMA_DEFAULT)['--bg']

  // Solo decide si se pinta el menú; los permisos los revisa cada ruta.
  const conSesion = (await cookies()).getAll().some(c => /^sb-.+-auth-token/.test(c.name))

  return (
    <html lang="es">
      <head>
        {/* La letra va aquí y no con @import en globals.css: el dev server lo borraba. */}
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..125,400..800&family=Bebas+Neue&family=DM+Mono:wght@400;500&display=swap" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content={themeColor} />
        {tema && <style id="tema-club" dangerouslySetInnerHTML={{ __html: cssDelTema(tema) }} />}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content={clubNombre} />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <link rel="icon" href="/icon-192.png" type="image/png" />
        {/*
          Chrome fires beforeinstallprompt during page load — usually before React
          hydrates, so a listener added in an effect misses it entirely and the
          install button never appears. Stash the event here, before hydration;
          useInstallState() picks it up from window.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__mbafcInstallPrompt=e;window.dispatchEvent(new Event('mbafc:installprompt'))});`,
          }}
        />
      </head>
      <body>
        <ServiceWorkerRegistration />
        <PullToRefresh>{children}</PullToRefresh>
        {conSesion && <MenuInferior />}
      </body>
    </html>
  )
}
