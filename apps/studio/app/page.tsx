import { StartComponent, StartSystem } from '@/components/StartForm'

export default function Home() {
  return (
    <>
      <h1>Atelier</h1>
      <p className="muted">
        A brief goes in. Options come back, each one through the same
        deterministic gate — contrast, target size, ARIA, focus, token
        discipline, keyboard behaviour. You choose. Nothing that fails is shown.
      </p>

      <h2>Start a system</h2>
      <p className="small muted">
        Three looks from one brief, each a charter that compiles and verifies
        its own contrast. Whichever you take is what every component
        afterwards is an expression of.
      </p>
      <StartSystem />

      <h2>Design a component</h2>
      <p className="small muted">
        Against a charter you have already locked. Three directions, each one
        generated, typechecked, rendered in both schemes and driven by its ARIA
        pattern&rsquo;s contract.
      </p>
      <StartComponent />
    </>
  )
}
