import { Link } from 'react-router'
import type { Access } from '../api/types'
import { pointsText, useRewards } from '../lib/rewards'
import '../styles/rewards.css'

/** The quiet way to the points page. Without an answer it is only the link, because Today works without points. */
export function PointsToday({ access }: { access: Access }) {
  const rewards = useRewards(access.activity)
  if (!access.activity) return null
  return (
    <p className="points-line">
      <Link to="/rewards">Points and rewards</Link>
      {rewards.data && <span>{pointsText(rewards.data.points.available)}</span>}
    </p>
  )
}
