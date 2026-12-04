'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentSummary } from '@/lib/system'

/**
 * The navigation, and the library.
 *
 * Client-side only because it needs the current path to mark what you are
 * looking at. The component list is passed down from the server layout, so
 * the browser never learns the engine's address.
 */
export function Sidebar({
  components,
  packageName,
}: {
  components: ComponentSummary[]
  packageName?: string
}) {
  const path = usePathname()

  return (
    <aside className="sidebar">
      <div className="brand">
        <b>Atelier</b>
        <span>{packageName ?? 'no package yet'}</span>
      </div>

      <nav className="nav">
        <Link href="/" data-active={path === '/'}>
          Library
        </Link>
        <Link href="/charter" data-active={path === '/charter'}>
          Charter
        </Link>
        <Link href="/refine" data-active={path === '/refine'}>
          Refine system
        </Link>
        <Link href="/cost" data-active={path === '/cost'}>
          Cost
        </Link>
        <Link href="/new" data-active={path === '/new'}>
          New
        </Link>
      </nav>

      <div>
        <div className="group-label">
          Components
          <span className="count">{components.length}</span>
        </div>
        <nav className="nav">
          {components.length === 0 ? (
            <span className="small faint" style={{ padding: '6px 10px' }}>
              Nothing generated yet.
            </span>
          ) : (
            components.map((component) => (
              <Link
                key={component.name}
                href={`/components/${component.name}`}
                data-active={path === `/components/${component.name}`}
              >
                {component.displayName}
                <span className="count">{component.variants.length}</span>
              </Link>
            ))
          )}
        </nav>
      </div>
    </aside>
  )
}
