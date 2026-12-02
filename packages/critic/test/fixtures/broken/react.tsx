import type { ComponentProps } from 'react'
import './broken.css'

export function Broken(props: ComponentProps<'button'>) {
  return <button {...props} className="at-broken" />
}
