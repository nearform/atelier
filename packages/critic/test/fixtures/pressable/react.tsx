import type { ComponentProps } from 'react'
import './pressable.css'

export function Pressable(props: ComponentProps<'button'>) {
  return <button {...props} className="at-pressable" />
}
