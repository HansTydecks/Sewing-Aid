import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { measurementsOf } from '../body/measurements'
import { Fitting } from '../app/fitting'
import { currentPerson, useApp } from '../app/store'
import { draftLingerie, isStyle } from '../garments/lingerie/draft'
import { draftTshirt } from '../garments/tshirt'

const fitting = new Fitting(import.meta.env.BASE_URL)

/** The chosen person's measurements, the pattern for them, and the state of the 3D fitting. */
export function useShirt() {
  const person = useApp(currentPerson), shirt = useApp((s) => s.shirt)
  const shape = JSON.stringify([person.figure, person.required, person.measured, person.build, person.lift, person.projection])
  // Renaming someone must not draft or drape again.
  const m = useMemo(() => measurementsOf(person), [shape])
  const name = shirt.garment
  const draft = useMemo(() => isStyle(name) ? draftLingerie(m, name, person.lingerie?.[name]) : draftTshirt(m, shirt), [shirt, name, m, person.lingerie])
  const fit = useSyncExternalStore(fitting.subscribe, fitting.snapshot)
  useEffect(() => fitting.want(m, 'cups' in draft ? null : draft), [m, draft])
  return { person, m, draft, fit }
}
export type Shirt = ReturnType<typeof useShirt>
