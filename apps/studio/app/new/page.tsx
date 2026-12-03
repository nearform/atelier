import { StartComponent, StartSystem } from '@/components/StartForm'
import { readSystem } from '@/lib/system'

export default async function New() {
  const system = await readSystem()

  return (
    <>
      <h1>New</h1>
      <p className="lede">
        A brief goes in. Options come back, each through the same deterministic
        gate. You choose — nothing that fails is shown.
      </p>

      <h2>A system</h2>
      <p className="small muted" style={{ maxWidth: '70ch' }}>
        Three looks from one brief, each a charter that compiles and verifies its
        own contrast. Whichever you take is what every component afterwards is an
        expression of.
      </p>
      <StartSystem />

      <h2>A component</h2>
      <p className="small muted" style={{ maxWidth: '70ch' }}>
        Against a charter you have already locked. Three directions, each one
        generated, typechecked, rendered in both schemes and driven by its ARIA
        pattern&rsquo;s contract.
      </p>
      <StartComponent systemDir={system?.dir} />
    </>
  )
}
