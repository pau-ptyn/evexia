import { useMutation } from '@tanstack/react-query'
import { useCallback, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api, post } from '../api/client'
import { useMe, useProfile } from '../api/queries'
import type { ReadResult } from '../api/types'
import { CameraDrawing, LoadingScreen, PaintButton, PaintField, PaintPanel, PlateDrawing } from '../art'
import { ConsentQuestion } from '../components/Consent'
import { focusTitle } from '../components/hooks'
import { ErrorNote, NotReady } from '../components/Problem'
import { Title } from '../components/Title'
import { setText, startMeal, useDrafts } from '../lib/draft'
import { isApp } from '../lib/native'
import { shrink } from '../lib/photo'

const MAX_HINT = 100
const MAX_TEXT = 500

/** Shared by the photo and typing screens: who may use them, and the way to choose by hand. */
function AddFood({ title, children }: { title: string; children: (byHand: () => void) => ReactNode }) {
  const me = useMe()
  const profile = useProfile()
  const navigate = useNavigate()
  const byHand = () => {
    startMeal('search')
    navigate('/check')
  }
  if (!profile.data || !me.data) return <NotReady of={[profile]} />
  let body: ReactNode
  if (!profile.data.access.food_log) body = <PaintPanel className="note inset"><p>{profile.data.message ?? 'The food log is not available with your health answers.'}</p></PaintPanel>
  else if (!me.data.ai_consent && !me.data.is_demo) body = <ConsentQuestion onByHand={byHand} />
  else body = children(byHand)
  return (
    <div className="page">
      <Title back="/">{title}</Title>
      {body}
    </div>
  )
}

export function FoodPhoto() {
  return <AddFood title="Food photo">{(byHand) => <PhotoForm byHand={byHand} />}</AddFood>
}

function PhotoForm({ byHand }: { byHand: () => void }) {
  const navigate = useNavigate()
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [photoNumber, setPhotoNumber] = useState(0)
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  /** The camera gave no photo. In the app this also happens, without a word, when Android does not allow the camera. */
  const [noPhoto, setNoPhoto] = useState(false)
  const cameraInput = useCallback((input: HTMLInputElement) => {
    camera.current = input
    const onCancel = () => setNoPhoto(isApp())
    input.addEventListener('cancel', onCancel) // React has no onCancel for inputs
    return () => {
      camera.current = null
      input.removeEventListener('cancel', onCancel)
    }
  }, [])
  const openCamera = () => {
    setNoPhoto(false)
    camera.current?.click()
  }
  /** The number of the newest choice. A slower, older one is ignored. */
  const latest = useRef(0)
  const [hint, setHint] = useState('')
  const read = useMutation({
    mutationFn: async (photo: File) => {
      const small = await shrink(photo)
      const form = new FormData()
      form.append('photo', small, small === photo ? photo.name : 'meal.jpg')
      if (hint.trim()) form.append('hint', hint.trim())
      return api<ReadResult>('/meals/read-photo', { method: 'POST', body: form })
    },
  })
  const send = (photo: File) => {
    focusTitle() // the whole form makes room for the waiting picture
    read.mutate(photo, {
      // Given here and not above, so an answer that comes after the person left does nothing.
      onSuccess: (result) => {
        startMeal('photo', result.items)
        navigate('/check', { replace: true })
      },
    })
  }
  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const chosen = input.files?.[0]
    if (!chosen) return
    const mine = ++latest.current
    read.reset()
    setOpening(true)
    setFailed(false)
    setNoPhoto(false)
    // Android lends the photo only for a short time, so the preview and the upload use a copy.
    const copy = await chosen.arrayBuffer().then((bytes) => new File([bytes], chosen.name, { type: chosen.type, lastModified: chosen.lastModified }), () => null)
    if (mine !== latest.current) return
    input.value = '' // so the same photo can be chosen again
    setOpening(false)
    setFailed(!copy)
    setPhotoNumber(mine)
    setFile(copy)
  }
  if (read.isPending) return <LoadingScreen className="in-page" message="Reading your photo. This can take up to 30 seconds." />
  return (
    <div className="photo-columns">
      {file ? <Preview key={photoNumber} file={file} /> : <PlateDrawing foods={[]} label="" />}
      <div className="narrow stack">
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden data-testid="camera" onChange={choose} />
        <input ref={album} type="file" accept="image/*" hidden data-testid="album" onChange={choose} />
        <p role="status" className="photo-status">{opening && !file ? 'Opening your photo' : ''}</p>
        {noPhoto && <p role="alert"><b>No photo was taken.</b> If the camera did not open, allow it in your phone's settings: Apps, Evexia, Permissions. You can also choose a photo.</p>}
        {failed && <p role="alert"><b>We could not open this photo. Please choose it again.</b></p>}
        {file ? (
          <>
            <PaintField label="What is it? (you can skip this)" help="A dish name helps, such as chicken adobo." maxLength={MAX_HINT} value={hint} onChange={(e) => setHint(e.target.value)} />
            <ErrorNote error={read.error} />
            <PaintButton size="big" full busy={opening} busyLabel="Opening your photo" onClick={() => send(file)}>Read this photo</PaintButton>
            <div className="form-buttons">
              <PaintButton variant="outline" onClick={openCamera}>Take another</PaintButton>
              <PaintButton variant="outline" onClick={() => album.current?.click()}>Choose another</PaintButton>
            </div>
          </>
        ) : (
          <>
            <p>Take the photo from above, with the whole plate in it.</p>
            <PaintButton size="big" full drawing={<CameraDrawing />} onClick={openCamera}>Open the camera</PaintButton>
            <PaintButton variant="outline" full onClick={() => album.current?.click()}>Choose a photo</PaintButton>
          </>
        )}
        <PaintButton variant="quiet" onClick={byHand}>Search for a food instead</PaintButton>
      </div>
    </div>
  )
}

function Preview({ file }: { file: File }) {
  const [errors, setErrors] = useState(0)
  const show = useCallback((img: HTMLImageElement) => {
    const url = URL.createObjectURL(file)
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  if (errors > 1) return <PaintPanel className="note inset"><p>We cannot show this photo, but you can still send it.</p></PaintPanel>
  return <div className="preview"><img key={errors /* the second try gets a new address */} ref={show} alt="Your food" onError={() => setErrors(errors + 1)} /></div>
}

export function TypeMeal() {
  return <AddFood title="Type a meal">{(byHand) => <TypeForm byHand={byHand} />}</AddFood>
}

function TypeForm({ byHand }: { byHand: () => void }) {
  const navigate = useNavigate()
  const { text } = useDrafts()
  const [empty, setEmpty] = useState(false)
  const read = useMutation({ mutationFn: (words: string) => post<ReadResult>('/meals/read-text', { text: words }) })
  const send = (words: string) =>
    read.mutate(words, {
      // Given here and not above, so an answer that comes after the person left does nothing.
      onSuccess: (result) => {
        startMeal('text', result.items)
        navigate('/check')
      },
    })
  return (
    <form
      className="narrow stack"
      onSubmit={(e) => {
        e.preventDefault()
        setEmpty(!text.trim())
        if (text.trim() && !read.isPending) send(text.trim())
      }}
    >
      <PaintField
        as="textarea" rows={4} label="What did you eat?" help="English, Filipino or both. Amounts help, such as 2 cups." placeholder="1 cup kanin, adobong manok, 1 itlog" maxLength={MAX_TEXT}
        value={text} error={empty && !text.trim() ? 'Type what you ate first.' : undefined} onChange={(e) => setText(e.target.value)}
      />
      <ErrorNote error={read.error} />
      <PaintButton type="submit" size="big" full busy={read.isPending} busyLabel="Reading your meal">Read my meal</PaintButton>
      <PaintButton variant="quiet" onClick={byHand}>Search for a food instead</PaintButton>
    </form>
  )
}
