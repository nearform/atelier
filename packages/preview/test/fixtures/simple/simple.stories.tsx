/** A plain, well-behaved component. The happy path for the sandbox. */
export const stories = [
  {
    id: 'default--default',
    variant: 'default' as const,
    state: 'default',
    pseudo: undefined,
    render: () => <button className="at-simple">Press me</button>,
  },
  {
    id: 'default--hover',
    variant: 'default' as const,
    state: 'hover',
    pseudo: 'hover' as const,
    render: () => <button className="at-simple">Press me</button>,
  },
]
