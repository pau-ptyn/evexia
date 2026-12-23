import { useRef, useState } from 'react'
import { useDeleteMeal } from '../api/queries'
import type { Access, SavedMeal } from '../api/types'
import { FoodDrawing, PaintButton } from '../art'
import { foodKind } from '../lib/foodKind'
import { kcalText, rangeText } from '../lib/numbers'
import { focusTitle } from './hooks'
import { ErrorNote } from './Problem'

export function MealsToday({ meals, access }: { meals: SavedMeal[]; access: Access }) {
  const summary = useRef<HTMLElement>(null)
  if (!meals.length) return <p className="soft">No food added today. A photo or a few words is enough.</p>
  /** The pressed button goes away with its meal. */
  const onRemoved = () => (meals.length > 1 ? summary.current?.focus() : focusTitle())
  return (
    <details className="meals">
      <summary ref={summary}>{meals.length === 1 ? '1 meal today' : `${meals.length} meals today`}</summary>
      <ul>
        {meals.map((meal) => <Meal key={meal.id} meal={meal} access={access} onRemoved={onRemoved} />)}
      </ul>
    </details>
  )
}

function Meal({ meal, access, onRemoved }: { meal: SavedMeal; access: Access; onRemoved: () => void }) {
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false)
  const remove = useDeleteMeal()
  const names = meal.items.map((i) => i.name).join(', ')
  const numbers = [access.calories && kcalText(meal.total.kcal), access.protein && `${rangeText(meal.total.protein)} g protein`].filter(Boolean)
  return (
    <li>
      <FoodDrawing kind={foodKind(meal.items[0]?.name ?? '')} size={44} />
      <div>
        <p><b>{names}</b></p>
        {numbers.length > 0 && <p className="soft">{numbers.join(', ')}</p>}
        <ErrorNote error={remove.error} />
      </div>
      {asking ? (
        <div role="group" aria-label={`Remove ${names}?`} className="meal-ask">
          <PaintButton autoFocus variant="outline" busy={remove.isPending} busyLabel="Removing" onClick={() => remove.mutateAsync(meal.id).then(onRemoved, () => {})}>Remove meal</PaintButton>
          <PaintButton variant="quiet" onClick={() => { setAsking(false); setKept(true) }}>Keep it</PaintButton>
        </div>
      ) : (
        <PaintButton autoFocus={kept} variant="quiet" aria-label={`Remove ${names}`} onClick={() => setAsking(true)}>Remove</PaintButton>
      )}
    </li>
  )
}
