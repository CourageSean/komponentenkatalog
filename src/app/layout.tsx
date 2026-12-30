import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { archivo } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Komponentenkatalog', template: '%s | Komponentenkatalog' },
  description: 'Katalog für optische Komponenten',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="de" className={archivo.variable}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#inhalt"
          className="absolute top-2 left-2 z-50 -translate-y-16 rounded-md bg-foreground px-4 py-2 text-background focus:translate-y-0"
        >
          Zum Inhalt springen
        </a>
        <SiteHeader />
        <main id="inhalt" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <footer className="border-t px-4 py-4 text-muted-foreground text-sm lg:px-6">Mockdaten</footer>
      </body>
    </html>
  )
}
