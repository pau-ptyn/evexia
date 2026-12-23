import { useNavigate } from 'react-router'
import { Figure, PaintButton } from '../art'
import { Outside } from '../components/Shell'
import { Title } from '../components/Title'

export function NotFound() {
  const navigate = useNavigate()
  return (
    <Outside art={<Figure pose="walk" mode="outline" size={300} />}>
      <Title>This page does not exist</Title>
      <p>The link may be old or mistyped.</p>
      <div className="form-buttons"><PaintButton onClick={() => navigate('/')}>Go to today</PaintButton></div>
    </Outside>
  )
}
