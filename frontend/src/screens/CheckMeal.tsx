import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Navigate, useNavigate } from 'react-router'
import { ApiError, post } from '../api/client'
import { previewQuery, useProfile } from '../api/queries'
import type { Access, MealItem, NewMeal, SavedMeal } from '../api/types'
import { FoodDrawing, PaintButton, PaintField, PaintPatch, PlateDrawing, Sea } from '../art'
import { FoodList, FoodSearch } from '../components/FoodSearch'
import { useDelayed, useWide } from '../components/hooks'
import { ErrorNote, NotReady } from '../components/Problem'
import { Title } from '../components/Title'
import { longDate, today } from '../lib/dates'
import { addFood, amountOf, chooseFood, clearDraft, editItem, removeItem, toRequest, useDrafts, type DraftItem, type MealDraft } from '../lib/draft'
import { foodKind } from '../lib/foodKind'
import { addRanges, gramsText, kcalText, rangeText } from '../lib/numbers'

export function CheckMeal() {
  const { meal } = useDrafts()
  const profile = useProfile()
  const [leaving, setLeaving] = useState(false)
  if (!meal) return leaving ? null : <Navigate to="/" replace />
  if (!profile.data) return <NotReady of={[profile]} />
  return <Check meal={meal} access={profile.data.access} onLeave={() => setLeaving(true)} />
}

const nameOf = (i: DraftItem) => i.food?.name ?? i.readName
const isSame = (sent: NewMeal, saved: SavedMeal) =>
  saved.items.length === sent.items.length && sent.items.every((i, n) => saved.items[n].food_id === i.food_id && Math.abs(saved.items[n].grams_low - i.grams_low) < 0.2 && Math.abs(saved.items[n].grams_high - i.grams_high) < 0.2)

/** The numbers for each food, or null while they are not known. */
function useNumbers(items: DraftItem[]): { numbers: (MealItem | null)[]; failed: boolean; retry: () => void } {
  const asked = useDelayed(JSON.stringify(items.map((i) => [i.key, i.food?.id ?? 0, amountOf(i)])), 300)
  const ready = new Set((JSON.parse(asked) as [string, number, unknown][]).map((x) => JSON.stringify(x)))
  const answers = useQueries({
    queries: items.map((i) => {
      const grams = amountOf(i)
      const settled = ready.has(JSON.stringify([i.key, i.food?.id ?? 0, grams]))
      const known = i.typed === null && i.known ? i.known : undefined
      return { ...previewQuery(i.food?.id ?? 0, grams?.low ?? 0, grams?.high ?? 0, known), enabled: Boolean(i.food && grams) && (settled || Boolean(known)) }
    }),
  })
  return {
    numbers: answers.map((a, n) => (items[n].food && amountOf(items[n]) ? (a.data ?? null) : null)),
    failed: answers.some((a) => a.error),
    retry: () => answers.forEach((a) => a.error && a.refetch()),
  }
}

function Check({ meal, access, onLeave }: { meal: MealDraft; access: Access; onLeave: () => void }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const { items } = meal
  const wide = useWide()
  const [adding, setAdding] = useState(!items.length)
  const [closed, setClosed] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const { numbers, failed, retry } = useNumbers(items)
  const save = useMutation({
    mutationFn: (body: NewMeal) => post<{ meal: SavedMeal }>('/meals', body),
    onSuccess: ({ meal: saved }, sent) => {
      client.invalidateQueries({ queryKey: ['meals'] })
      const text = isSame(sent, saved) ? 'Meal saved' : 'This meal was already saved before your last change. To change it, remove it below and add it again.'
      onLeave()
      navigate('/', { replace: true, state: { saved: text } })
      clearDraft()
    },
  })
  const unchecked = save.error instanceof ApiError && save.error.code === 'please_check'

  const goTo = (selector: string) => list.current?.querySelector<HTMLElement>(selector)?.focus()
  useEffect(() => {
    if (unchecked) goTo('[data-confirm]')
  }, [unchecked, save.error])

  const press = () => {
    const noFood = items.find((i) => !i.food)
    const noGrams = items.find((i) => !amountOf(i))
    setProblem(noFood ? `Choose the food for "${noFood.readName}", or remove it.` : noGrams ? `Enter the grams for ${nameOf(noGrams)}.` : null)
    if (noFood) goTo(`[data-key="${noFood.key}"] button`)
    else if (noGrams) goTo(`[data-key="${noGrams.key}"] input`)
    const body = toRequest(meal)
    if (body) save.mutate(body)
  }

  const known = numbers.filter((n) => n !== null)
  const complete = items.length > 0 && known.length === items.length
  const waiting = toRequest(meal) ? 'Working it out' : 'Not complete yet'
  const total = (name: 'kcal' | 'protein') => addRanges(known.map((n) => n[name]))

  return (
    <div className="page check-page">
      <Title back="/" note={meal.date === today() ? undefined : `For ${longDate(meal.date)}`}>{items.length ? 'Check your meal' : 'Choose your food'}</Title>
      <PlateDrawing foods={items.slice(0, 3).map((i) => foodKind(nameOf(i)))} label="" maxHeight={wide ? undefined : 150} className="check-plate" />
      <div className="check-list">
        <ul ref={list} className="items">
          {items.map((item, n) => <Item key={item.key} item={item} numbers={numbers[n]} access={access} />)}
        </ul>
        {failed && (
          <div className="note" role="alert">
            <p>Some numbers did not load. You can still save.</p>
            <PaintButton variant="quiet" onClick={retry}>Try again</PaintButton>
          </div>
        )}
        {adding && (
          <section className="adding" aria-label="Add a food">
            <FoodSearch
              autoFocus={items.length > 0}
              showCalories={access.calories}
              label="Search for a food to add"
              onChoose={(food) => {
                flushSync(() => {
                  addFood(food)
                  setAdding(false)
                  setClosed(false)
                  setProblem(null)
                })
                goTo('.item:last-child') // the search that had the focus is gone
              }}
            />
            {items.length > 0 && <PaintButton variant="quiet" onClick={() => { setAdding(false); setClosed(true) }}>Close search</PaintButton>}
          </section>
        )}
      </div>
      <p className="disclaimer check-note">Estimate only, not medical advice.</p>
      {(items.length > 0 || !adding) && <Sea className="page-sea check-sea">
        {items.length > 0 && (
          <dl className="total" aria-live="polite">
            {access.calories && <div><dt>Total</dt><dd className="total-kcal">{complete ? kcalText(total('kcal')) : waiting}</dd></div>}
            {access.protein && <div><dt>Protein</dt><dd>{complete ? `${rangeText(total('protein'))} g` : waiting}</dd></div>}
          </dl>
        )}
        {problem && <p role="alert" className="sea-error">{problem}</p>}
        <ErrorNote error={problem ? null : save.error} />
        <div className="check-buttons">
          {items.length > 0 && <PaintButton busy={save.isPending} busyLabel="Saving" onClick={press}>Save meal</PaintButton>}
          {!adding && <PaintButton autoFocus={closed} variant="outline" onClick={() => setAdding(true)}>Add a food</PaintButton>}
        </div>
      </Sea>}
    </div>
  )
}

function Item({ item, numbers, access }: { item: DraftItem; numbers: MealItem | null; access: Access }) {
  const [open, setOpen] = useState(!item.food)
  const marked = item.check && !item.confirmed
  const grams = amountOf(item)
  const name = nameOf(item)
  const span = grams && grams.low !== grams.high ? `${rangeText([grams.low, grams.high])} g` : null
  const isOpen = open || !item.food
  const row = useRef<HTMLLIElement>(null)
  /** The pressed button goes away, so focus moves to the row it was in. */
  const settle = (change: () => void) => {
    change()
    setOpen(false)
    row.current?.focus()
  }
  const remove = () => {
    removeItem(item.key)
    document.querySelector('h1')?.focus()
  }
  return (
    <li ref={row} tabIndex={-1} className={`item ${marked ? 'is-marked' : ''}`} data-key={item.key}>
      {marked && <PaintPatch tone="check" seed={55} />}
      <FoodDrawing kind={foodKind(name)} size={48} />
      <div className="item-text">
        <h2>{name}</h2>
        {item.food && access.calories && <p>{numbers ? kcalText(numbers.kcal) : grams ? 'Working it out' : 'Enter the grams'}</p>}
        {marked && !item.food && <p className="item-mark">Choose the food</p>}
      </div>
      {item.food && (
        <PaintField
          className="item-grams" label={`Grams of ${name}`} hideLabel unit="g" inputMode="decimal" autoComplete="off" error={grams ? undefined : '1 to 5,000'}
          value={item.typed ?? gramsText(Math.round(item.likely)).replace(',', '')} onChange={(e) => editItem(item.key, { typed: e.target.value })} onFocus={(e) => e.target.select()}
        />
      )}
      {item.food && (
        <div className="item-more soft">
          <p>{span && `${span}. `}Source: {item.food.source_label}</p>
          {marked && <p><span className="item-mark">Not sure, please check</span>{item.reason && `. ${item.reason}.`}</p>}
        </div>
      )}
      <div className="item-buttons">
        {marked && item.food && <PaintButton variant="outline" data-confirm onClick={() => settle(() => editItem(item.key, { confirmed: true }))}>Yes, this is right</PaintButton>}
        {item.food && <PaintButton variant="quiet" aria-expanded={open} aria-label={`Change ${name}`} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</PaintButton>}
        <PaintButton variant="quiet" aria-label={`Remove ${name}`} onClick={remove}>Remove</PaintButton>
      </div>
      {isOpen && (
        <div className="item-open">
          {item.food && item.food.portions.length > 0 && (
            <div className="portions" role="group" aria-label="Common amounts">
              {item.food.portions.map((p, n) => (
                <PaintButton key={n /* two portions can have the same name */} variant="outline" onClick={() => editItem(item.key, { typed: String(p.grams) })}>{p.label}, {gramsText(p.grams)} g</PaintButton>
              ))}
            </div>
          )}
          {item.choices.length > 0 && (
            <>
              <h3>Is it one of these?</h3>
              <FoodList
                foods={item.choices.filter((c) => c.id !== item.food?.id)} label={`Choices for ${item.readName}`} showCalories={access.calories}
                onChoose={(food) => settle(() => chooseFood(item.key, food))}
              />
            </>
          )}
          <FoodSearch
            showCalories={access.calories} label={item.food ? 'Search for another food' : 'Search for the food'}
            onChoose={(food) => settle(() => chooseFood(item.key, food))}
          />
        </div>
      )}
    </li>
  )
}
