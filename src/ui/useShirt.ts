import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { measurementsOf } from '../body/measurements'
import { Fitting } from '../app/fitting'
import { currentPerson, useApp } from '../app/store'
import { draftTshirt } from '../garments/tshirt'

const fitting = new Fitting(import.meta.env.BASE_URL)

/** The chosen person's measurements, the pattern for them, and the state of the 3D fitting. */
export function useShirt() {
  const person = useApp(currentPerson), shirt = useApp((s) => s.shirt)
  const shape = JSON.stringify([person.figure, person.required, person.measured])
  // Renaming someone must not draft or drape again.
  const m = useMemo(() => measurementsOf(person), [shape])
  const draft = useMemo(() => draftTshirt(m, shirt), [m, shirt])
  const fit = useSyncExternalStore(fitting.subscribe, fitting.snapshot)
  useEffect(() => fitting.want(m, draft), [m, draft])
  return { person, m, draft, fit }
}
export type Shirt = ReturnType<typeof useShirt>
