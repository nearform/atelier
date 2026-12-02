import { StartForm } from '@/components/StartForm'

export default function Home() {
  return (
    <>
      <h1>Atelier</h1>
      <p className="muted">
        A brief goes in. Three design directions come back, each one through the same
        deterministic gate — contrast, target size, ARIA, focus, token discipline,
        keyboard behaviour. You choose. Nothing that fails is shown.
      </p>
      <StartForm />
    </>
  )
}
