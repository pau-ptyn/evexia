import { useId, useState } from 'react'
import { useFoods } from '../api/queries'
import type { Food } from '../api/types'
import { FoodDrawing, PaintField } from '../art'
import { foodKind } from '../lib/foodKind'
import { count } from '../lib/numbers'
import { useDelayed } from './hooks'
import { ErrorNote } from './Problem'

export function FoodList({ foods, onChoose, showCalories, label }: { foods: Food[]; onChoose: (food: Food) => void; showCalories: boolean; label: string }) {
  return (
    <ul className="food-list" aria-label={label}>
      {foods.map((food) => (
        <li key={food.id}>
          <button type="button" onClick={() => onChoose(food)}>
            <FoodDrawing kind={foodKind(food.name)} size={36} />
            <span>
              <b>{food.name}</b>
              <span className="soft">{showCalories && `${count(food.kcal_100g)} kcal in 100 g. `}{food.source_label}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function FoodSearch({ onChoose, showCalories, autoFocus, label = 'Search for a food' }: { onChoose: (food: Food) => void; showCalories: boolean; autoFocus?: boolean; label?: string }) {
  const [text, setText] = useState('')
  const query = useDelayed(text.trim(), 250)
  const found = useFoods(query)
  const status = useId()
  const waiting = query.length >= 2 && found.isFetching && !found.data
  return (
    <div className="search" role="search">
      <PaintField label={label} help="English or Filipino, such as kanin" type="search" enterKeyHint="search" autoComplete="off" autoFocus={autoFocus} value={text} aria-describedby={status} onChange={(e) => setText(e.target.value)} />
      <p id={status} role="status" className="soft">
        {waiting ? 'Searching' : found.data && query.length >= 2 ? (found.data.length ? `${found.data.length} found` : `We do not have "${query}" yet. Try a simpler name.`) : ''}
      </p>
      <ErrorNote error={found.error} />
      {found.data && query.length >= 2 && <FoodList foods={found.data} onChoose={onChoose} showCalories={showCalories} label="Foods found" />}
    </div>
  )
}
