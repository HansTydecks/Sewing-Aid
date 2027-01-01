import type { Worn } from './useGarment'
import { bustFit, fitCue } from '../drape/bust'
import { cm, num, signed } from '../i18n'
import { useText } from './controls'

export function BustFit({ fit, draft, m }: Pick<Worn, 'fit' | 'draft' | 'm'>) {
  const { lang, t } = useText(),
    de = lang === 'de'
  if (m.figure !== 'female' || draft.base !== 'tshirt' || 'cups' in draft) return null
  const ready = !fit.failed && !fit.busy && fit.garment?.key && fit.garment.draft === draft && fit.body
  const result = ready && fit.garment?.draped ? bustFit(fit.garment.draped, ready.body.levels.chest, m.chest) : null
  const ease = draft.finished.chest - m.chest
  const waist = ready && fit.garment?.draped ? bustFit(fit.garment.draped, ready.body.levels.waist, m.waist) : null
  const hints = de
    ? {
        local:
          'Die Brust spannt, an der Taille ist Platz. Schultern prüfen und am Probeteil nur das Vorderteil über der Brust erweitern.',
        pull: 'Zug über der Brust. Vor einer Änderung der Gesamtweite Schultern und Taille in der Passformkarte prüfen.',
        room: 'Viel Abstand vorn. Für einen engeren Sitz die Brustweite schrittweise verringern.',
        check: 'Für lokale Zugstellen die Passformkarte prüfen.',
      }
    : {
        local:
          'The bust pulls while the waist hangs loose. If the shoulders fit, try a full-bust adjustment on a test garment before sizing up.',
        pull: 'The front is stretching. Check the shoulders and waist on the fit map before increasing chest ease.',
        room: 'There is room at the front. For a closer silhouette, reduce chest ease in small steps.',
        check: 'Check the fit map for small areas of pulling.',
      }
  const advice = result && hints[fitCue(result, waist, draft.options.stretch)]
  return (
    <section className="bustFit" aria-live="polite">
      <strong>{de ? 'Sitz an der Brust' : 'Bust fit'}</strong>
      <p>
        {de ? 'Körper' : 'Body'} {cm(lang, m.chest)} → {de ? 'Kleidungsstück' : 'Garment'} {cm(lang, draft.finished.chest)} cm (
        {signed(lang, ease)} cm)
      </p>
      {result ? (
        <>
          <div className="pair">
            <span>
              {de ? 'Dehnung vorn¹' : 'Front stretch¹'}
              <b>{num(lang, result.stretch)}%</b>
            </span>
            <span>
              {de ? 'Abstand vorn²' : 'Front gap²'}
              <b>{cm(lang, result.gap)} cm</b>
            </span>
          </div>
          {waist && (
            <p>
              {de ? 'Abstand vorn an der Taille²' : 'Front waist gap²'} {cm(lang, waist.gap)} cm
            </p>
          )}
          <p>{advice}</p>
          <small>
            {de
              ? 'Simulierter Sitz. ¹ 90. Perzentil der Querdehnung, ² mittlerer Abstand (Median).'
              : 'Simulated fit. ¹ 90th percentile of crosswise stretch. ² Median distance from the body.'}
          </small>
        </>
      ) : (
        <p>
          {fit.failed
            ? t.view.fitFailed
            : ready
              ? de
                ? 'Zu wenig Stoff auf Brusthöhe für eine Auswertung.'
                : 'Too little fabric at bust height to estimate fit.'
              : t.view.updating}
        </p>
      )}
    </section>
  )
}
