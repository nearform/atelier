import { Pressable } from './react.js'

export const stories = [
  { id: 'default--default', variant: 'default', state: 'default', pseudo: undefined,
    render: () => <Pressable>Go</Pressable> },
  { id: 'default--hover', variant: 'default', state: 'hover', pseudo: 'hover' as const,
    render: () => <Pressable>Go</Pressable> },
  { id: 'default--active', variant: 'default', state: 'active',
    pseudo: 'active' as const, render: () => <Pressable>Go</Pressable> },
]
