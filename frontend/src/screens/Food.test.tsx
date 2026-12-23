import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { today } from '../lib/dates'
import { Failure, food, mealItem, open, serve, USER, page, NOTHING } from '../test/server'

const RICE = food(1, 'White rice')
const ADOBO = food(2, 'Chicken adobo', 200)
const PORK = food(3, 'Pork adobo', 300)
const read = {
  items: [
    { read_name: 'rice', grams_low: 100, grams_likely: 150, grams_high: 200, item: mealItem(RICE, 100, 200), check: false, check_reason: null, choices: [] },
    { read_name: 'adobo', grams_low: 100, grams_likely: 150, grams_high: 200, item: mealItem(ADOBO, 100, 200), check: true, check_reason: 'It could be another food', choices: [ADOBO, PORK] },
  ],
  total: {}, scans_left: 9,
}
const foods = [RICE, ADOBO, PORK]
const preview = ({ items }: { items: { food_id: number; grams_low: number; grams_high: number }[] }) => ({ items: items.map((i) => mealItem(foods.find((f) => f.id === i.food_id)!, i.grams_low, i.grams_high)), total: {} })
const save = (body: { items: { food_id: number; grams_low: number; grams_high: number }[] }) => ({ meal: { id: 'm', ...body, total: {} } })

async function typed(answers = {}) {
  const api = serve({ 'POST /meals/read-text': read, 'POST /meals/preview': preview, 'POST /meals': save, ...answers })
  const user = open('/type')
  await user.type(await screen.findByLabelText('What did you eat?'), 'rice and adobo')
  await user.click(screen.getByRole('button', { name: 'Read my meal' }))
  await screen.findByRole('heading', { name: 'Check your meal' })
  return { api, user }
}
const grams = (name: string) => screen.getByLabelText(`Grams of ${name}`)

describe('permission', () => {
  const off = { 'GET /auth/me': { user: { ...USER, ai_consent: false } } }
  test('is asked once in clear words before a photo', async () => {
    const api = serve({ ...off, 'POST /auth/ai-consent': { user: USER } })
    const user = open('/photo')
    expect(await screen.findByText(/people may review them/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open the camera' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, I agree' }))
    expect(await screen.findByRole('button', { name: 'Open the camera' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Food photo' })).toHaveFocus()
    expect(api.sent('POST /auth/ai-consent')).toEqual([{ agree: true }])
  })
  test('saying no leads to search', async () => {
    serve({ ...off, 'GET /foods': { items: [RICE] }, 'POST /meals/preview': preview })
    const user = open('/type')
    await user.click(await screen.findByRole('button', { name: 'No, choose food by hand' }))
    await user.type(await screen.findByLabelText('Search for a food to add'), 'kanin')
    await user.click(await screen.findByRole('button', { name: /White rice/ }))
    expect(grams('White rice')).toHaveValue('158')
  })
})

describe('photo', () => {
  test('has a camera input and one without capture', async () => {
    serve()
    open('/photo')
    expect(await screen.findByTestId('camera')).toHaveAttribute('capture', 'environment')
    expect(screen.getByTestId('album')).not.toHaveAttribute('capture')
    expect(screen.getByTestId('album')).toHaveAttribute('accept', 'image/*')
  })
  test('says what to do when the app gets no photo, because Android does not say why', async () => {
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: {} })
    serve()
    const user = open('/photo')
    fireEvent(await screen.findByTestId('camera'), new Event('cancel', { bubbles: true }))
    expect(screen.getByText(/If the camera did not open, allow it/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open the camera' }))
    expect(screen.queryByText(/did not open/)).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })
  test('says nothing about Android on the website', async () => {
    serve()
    open('/photo')
    fireEvent(await screen.findByTestId('camera'), new Event('cancel', { bubbles: true }))
    expect(screen.queryByText(/did not open/)).not.toBeInTheDocument()
  })
  test('is sent with the hint, and a failure keeps both', async () => {
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    const api = serve({ 'POST /meals/read-photo': new Failure(503, 'reader_busy', 'Food reading is busy right now.') })
    const user = open('/photo')
    await user.upload(await screen.findByTestId('album'), new File(['x'], 'meal.heic', { type: 'image/heic' }))
    await user.type(screen.getByLabelText(/What is it/), 'adobo')
    await user.click(screen.getByRole('button', { name: 'Read this photo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('busy')
    expect(screen.getByRole('heading', { name: 'Food photo' })).toHaveFocus()
    expect(screen.getByLabelText(/What is it/)).toHaveValue('adobo')
    expect(api.sent('POST /meals/read-photo')[0].get('hint')).toBe('adobo')
    api.set('POST /meals/read-photo', read)
    await user.click(screen.getByRole('button', { name: 'Read this photo' }))
    expect(await screen.findByRole('heading', { name: 'Check your meal' })).toBeInTheDocument()
  })
})

describe('a chosen photo', () => {
  const photo = (name: string, bytes: () => Promise<ArrayBuffer>) => Object.assign(new File(['phone'], name, { type: 'image/heic', lastModified: 5 }), { arrayBuffer: bytes })
  const bytesOf = (text: string) => async () => new TextEncoder().encode(text).buffer as ArrayBuffer
  const choose = (file: File) => fireEvent.change(screen.getByTestId('album'), { target: { files: [file] } })
  const shown = () => vi.mocked(URL.createObjectURL).mock.calls.map(([f]) => (f as File).name)
  const start = async (answers = {}) => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = () => {}
    const api = serve({ 'POST /meals/read-photo': read, ...answers })
    const user = open('/photo')
    await screen.findByTestId('album')
    return { api, user }
  }

  test('is copied, and the copy is what is shown and sent', async () => {
    const { api, user } = await start()
    const original = photo('meal.heic', bytesOf('copy'))
    choose(original)
    await screen.findByAltText('Your food')
    await user.click(screen.getByRole('button', { name: 'Read this photo' }))
    await screen.findByRole('heading', { name: 'Check your meal' })
    const sent = api.sent('POST /meals/read-photo')[0].get('photo') as File
    expect([sent.name, sent.type, sent.size]).toEqual(['meal.heic', 'image/heic', 4])
    expect(vi.mocked(URL.createObjectURL).mock.calls[0][0]).not.toBe(original)
  })

  test('that cannot be copied can be chosen again', async () => {
    await start()
    choose(photo('gone.jpg', () => Promise.reject(new Error('gone'))))
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not open this photo. Please choose it again.')
    choose(photo('here.jpg', bytesOf('ok')))
    expect(await screen.findByAltText('Your food')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  test('an older choice that finishes later is ignored', async () => {
    await start()
    let finish = (_bytes: ArrayBuffer) => {}
    choose(photo('old.jpg', () => new Promise((done) => (finish = done))))
    choose(photo('new.jpg', bytesOf('new')))
    await screen.findByAltText('Your food')
    finish(new ArrayBuffer(3))
    await new Promise((done) => setTimeout(done, 20))
    expect(shown()).toEqual(['new.jpg'])
  })

  test('the preview is tried twice before giving up', async () => {
    await start()
    choose(photo('meal.heic', bytesOf('copy')))
    fireEvent.error(await screen.findByAltText('Your food'))
    expect(shown()).toHaveLength(2)
    fireEvent.error(screen.getByAltText('Your food'))
    expect(screen.getByText('We cannot show this photo, but you can still send it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Read this photo' })).toBeEnabled()
  })
})

describe('typed meal', () => {
  test('keeps the text when reading fails', async () => {
    serve({ 'POST /meals/read-text': new Failure(422, 'no_food', 'We could not find any food in what you typed.') })
    const user = open('/type')
    await user.type(await screen.findByLabelText('What did you eat?'), 'blorp')
    await user.click(screen.getByRole('button', { name: 'Read my meal' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not find')
    expect(screen.getByLabelText('What did you eat?')).toHaveValue('blorp')
  })
})

describe('an answer that comes after the person left', () => {
  const late = async (path: string, key: string) => {
    let finish: (answer: unknown) => void = () => {}
    const api = serve({ [key]: () => new Promise((done) => (finish = done)), 'GET /foods': { items: [PORK] }, 'POST /meals/preview': preview })
    const user = open(path)
    const answer = async () => {
      finish(read)
      await new Promise((done) => setTimeout(done, 50))
    }
    return { api, user, answer }
  }

  test('typed: does not replace the meal chosen by hand', async () => {
    const { user, answer } = await late('/type', 'POST /meals/read-text')
    await user.type(await screen.findByLabelText('What did you eat?'), 'rice')
    await user.click(screen.getByRole('button', { name: 'Read my meal' }))
    await user.click(screen.getByRole('button', { name: 'Search for a food instead' }))
    await user.type(await screen.findByLabelText('Search for a food to add'), 'pork')
    await user.click(await screen.findByRole('button', { name: /Pork adobo/ }))
    await answer()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Pork adobo'])
  })

  test('photo: does not open the meal after Back', async () => {
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    const { api, user, answer } = await late('/photo', 'POST /meals/read-photo')
    await user.upload(await screen.findByTestId('album'), new File(['x'], 'meal.heic', { type: 'image/heic' }))
    await user.click(screen.getByRole('button', { name: 'Read this photo' }))
    await waitFor(() => expect(api.sent('POST /meals/read-photo')).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/'))
    await answer()
    expect(screen.getByTestId('where').textContent).toBe('/')
    expect(JSON.parse(sessionStorage.getItem('evexia-draft') ?? '{}').meal ?? null).toBeNull()
  })
})

describe('check your meal', () => {
  test('the empty cloth is not shown while the first food is searched', async () => {
    serve({ 'GET /foods': { items: [RICE] }, 'POST /meals/preview': preview })
    const user = open('/type')
    await user.click(await screen.findByRole('button', { name: 'Search for a food instead' }))
    await user.type(await screen.findByLabelText('Search for a food to add'), 'rice')
    expect(document.querySelector('.check-sea')).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /White rice/ }))
    expect(document.querySelector('.check-sea')).toBeInTheDocument()
  })

  test('portions with the same name are all shown, without a warning', async () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {})
    const twice = { ...RICE, portions: [{ label: '1 piece', grams: 40 }, { label: '1 piece', grams: 60 }] }
    const { user } = await typed({ 'POST /meals/read-text': { ...read, items: [{ ...read.items[0], item: mealItem(twice, 100, 200) }] } })
    await user.click(screen.getByRole('button', { name: 'Change White rice' }))
    expect(screen.getAllByRole('button', { name: /^1 piece/ })).toHaveLength(2)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test('sends the range for an untouched item, and an exact number once typed', async () => {
    const { api, user } = await typed()
    expect(screen.getByText('330 to 660 kcal')).toBeInTheDocument()
    await user.clear(grams('White rice'))
    await user.type(grams('White rice'), '180')
    expect(await screen.findByText('230 kcal')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, this is right' }))
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText('Meal saved')).toBeInTheDocument()
    expect(api.sent('POST /meals')).toEqual([{
      client_id: expect.any(String), date: today(), method: 'text',
      items: [{ food_id: 1, grams_low: 180, grams_high: 180, confirmed: true }, { food_id: 2, grams_low: 100, grams_high: 200, confirmed: true }],
    }])
  })

  test('an unchecked food goes as not confirmed, and the answer leads back to it', async () => {
    const { api, user } = await typed({ 'POST /meals': new Failure(422, 'please_check', 'Please check the foods marked "Not sure" before saving.') })
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Please check the foods')
    expect(api.sent('POST /meals')[0].items[1].confirmed).toBe(false)
    expect(screen.getByRole('button', { name: 'Yes, this is right' })).toHaveFocus()
  })

  test('focus goes to the food that was added, and back to the button when the search is closed', async () => {
    const { user } = await typed({ 'GET /foods': { items: [PORK] } })
    await user.click(screen.getByRole('button', { name: 'Add a food' }))
    await user.click(screen.getByRole('button', { name: 'Close search' }))
    expect(screen.getByRole('button', { name: 'Add a food' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Add a food' }))
    await user.type(screen.getByLabelText('Search for a food to add'), 'pork')
    await user.click(await screen.findByRole('button', { name: /Pork adobo/ }))
    expect(screen.getByRole('heading', { name: 'Pork adobo' }).closest('li')).toHaveFocus()
  })

  test('a retry after a lost answer uses the same client id and keeps edited grams', async () => {
    const { api, user } = await typed({ 'POST /meals': 'offline' })
    await user.click(screen.getByRole('button', { name: 'Yes, this is right' }))
    await user.clear(grams('White rice'))
    await user.type(grams('White rice'), '90')
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/)
    expect(grams('White rice')).toHaveValue('90')
    api.set('POST /meals', save)
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    await screen.findByText('Meal saved')
    const [first, second] = api.sent('POST /meals')
    expect(second).toEqual(first)
  })

  test('two quick taps send one request', async () => {
    let finish: (answer: unknown) => void = () => {}
    const { api, user } = await typed({ 'POST /meals': () => new Promise((done) => (finish = done)) })
    await user.click(screen.getByRole('button', { name: 'Yes, this is right' }))
    await user.dblClick(screen.getByRole('button', { name: 'Save meal' }))
    expect(api.sent('POST /meals')).toHaveLength(1)
    finish(save(api.sent('POST /meals')[0]))
    expect(await screen.findByText('Meal saved')).toBeInTheDocument()
  })

  test('says so when an earlier version was saved', async () => {
    const { user } = await typed({ 'POST /meals': (b: never) => { const m = save(b); return { meal: { ...m.meal, items: m.meal.items.map((i) => ({ ...i, grams_low: 1 })) } } } })
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText(/already saved before your last change/)).toBeInTheDocument()
  })

  test('a late reply never shows on a newer number', async () => {
    const waiting = new Map<number, () => void>()
    const slow = (body: Parameters<typeof preview>[0]) => new Promise((done) => waiting.set(body.items[0].grams_low, () => done(preview(body))))
    const { user } = await typed({ 'POST /meals/preview': slow })
    await user.clear(grams('White rice'))
    await user.type(grams('White rice'), '100')
    await waitFor(() => expect(waiting.has(100)).toBe(true))
    await user.type(grams('White rice'), '0')
    await waitFor(() => expect(waiting.has(1000)).toBe(true))
    waiting.get(1000)!()
    expect(await screen.findByText('1,300 kcal')).toBeInTheDocument()
    waiting.get(100)!()
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.getByText('1,300 kcal')).toBeInTheDocument()
  })

  test('another food can be chosen, which settles the doubt', async () => {
    const { user } = await typed()
    await user.click(screen.getByRole('button', { name: 'Change Chicken adobo' }))
    await user.click(within(screen.getByRole('list', { name: 'Choices for adobo' })).getByRole('button', { name: /Pork adobo/ }))
    expect(await screen.findByRole('heading', { name: 'Pork adobo' })).toBeInTheDocument()
    expect(screen.queryByText('Not sure, please check')).not.toBeInTheDocument()
  })

  test('a food we do not know must be chosen or removed', async () => {
    const unknown = { ...read.items[0], read_name: 'blorp', item: null, check: true, check_reason: 'Choose the food', choices: [] }
    const { api, user } = await typed({ 'POST /meals/read-text': { ...read, items: [read.items[0], unknown] } })
    expect(screen.getByLabelText('Search for the food')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the food for "blorp", or remove it.')
    expect(api.sent('POST /meals')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Remove blorp' }))
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText('Meal saved')).toBeInTheDocument()
  })

  test('grams must be a real amount', async () => {
    const { api, user } = await typed()
    await user.clear(grams('White rice'))
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the grams for White rice.')
    expect(grams('White rice')).toHaveFocus()
    expect(api.sent('POST /meals')).toHaveLength(0)
  })

  test('shows no calories or protein to people who should not see them', async () => {
    await typed({ 'GET /profile': page({ access: { ...NOTHING, food_log: true }, target: null }) })
    expect(document.body).not.toHaveTextContent(/kcal|protein/i)
    expect(screen.getByRole('button', { name: 'Save meal' })).toBeInTheDocument()
  })
})
