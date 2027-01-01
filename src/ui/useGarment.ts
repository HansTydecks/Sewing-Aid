import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { measurementsOf } from '../body/measurements'
import { Fitting } from '../app/fitting'
import { currentPerson, useApp } from '../app/store'
import { draftOf } from '../garments'

const fitting = new Fitting(import.meta.env.BASE_URL)

/** The chosen person's measurements, the pattern for them, and the state of the 3D fitting. */
export function useGarment() {
  const [fall,setFall]=useState("fluid")
  const person = useApp(currentPerson), base = useApp((s) => s.base), tshirt = useApp((s) => s.shirt), skirt = useApp((s) => s.skirt), kit = useApp((s) => s.kit), width = useApp((s) => s.fabricWidth)
  const shape = JSON.stringify([person.figure, person.required, person.measured, person.build, person.lift, person.projection, person.fullness, person.spacing, person.breadth])
  // Renaming someone must not draft or drape again.
  const m = useMemo(() => measurementsOf(person), [shape])
  const draft = useMemo(() => draftOf(base, { tshirt, skirt, kit }, m, width, person.lingerie), [m, base, tshirt, skirt, kit, width, person.lingerie])
  const fit = useSyncExternalStore(fitting.subscribe, fitting.snapshot)
  useEffect(() => fitting.want(m, 'cups' in draft ? null : draft, fall==='fluid'?.36:fall==='crisp'?2.4:1), [m, draft, fall])
  return { person, m, draft, fit, fall, setFall }
}
export type Worn = ReturnType<typeof useGarment>
