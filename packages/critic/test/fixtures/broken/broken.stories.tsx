import { Broken } from './react.js'

export const stories = [
  { id: 'default--default', variant: 'default', state: 'default', pseudo: undefined,
    render: () => <Broken>Go</Broken> },
  { id: 'default--hover', variant: 'default', state: 'hover', pseudo: 'hover' as const,
    render: () => <Broken>Go</Broken> },
  { id: 'default--focus-visible', variant: 'default', state: 'focus-visible',
    pseudo: 'focus-visible' as const, render: () => <Broken>Go</Broken> },
  { id: 'default--active', variant: 'default', state: 'active',
    pseudo: 'active' as const, render: () => <Broken>Go</Broken> },
]
