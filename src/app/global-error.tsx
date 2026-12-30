'use client'

import ErrorPage from './error'
import { archivo } from './fonts'
import './globals.css'

// for errors in the header, error.tsx only covers the pages
export default function GlobalError(props: Parameters<typeof ErrorPage>[0]) {
  return (
    <html lang="de" className={archivo.variable}>
      <body>
        <title>Fehler | Komponentenkatalog</title>
        <ErrorPage {...props} />
      </body>
    </html>
  )
}
