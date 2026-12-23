import { useNavigate } from 'react-router'
import { useMe } from '../api/queries'
import { Figure, PaintButton } from '../art'
import { Outside } from '../components/Shell'
import { Title } from '../components/Title'

export function NotFound() {
  const navigate = useNavigate()
  const signedOut = useMe().data === null
  return (
    <Outside art={<Figure pose="walk" mode="outline" size={300} />}>
      <Title>This page does not exist</Title>
      <p>The link may be old or mistyped.</p>
      <div className="form-buttons"><PaintButton onClick={() => navigate(signedOut ? '/welcome' : '/')}>{signedOut ? 'Go to the start page' : 'Go to Today'}</PaintButton></div>
    </Outside>
  )
}
