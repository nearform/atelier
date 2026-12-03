import type { ReactNode } from 'react'
import { Sidebar } from '@/components/Sidebar'
import { readSystem } from '@/lib/system'
import './globals.css'

export const metadata = {
  title: 'Atelier',
  description: 'Design a component system by choosing between real, checked options.',
}

/**
 * The shell.
 *
 * The component list is read here rather than per page, so the library is
 * always in view: the point of a design system is the whole of it, and a tool
 * that shows you one component at a time hides the thing you are building.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const system = await readSystem()

  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Sidebar
            components={system?.components ?? []}
            packageName={system?.packageName}
          />
          <main className="content">{children}</main>
        </div>
      </body>
    </html>
  )
}
