import { useMutation, useQueryClient } from '@tanstack/react-query'
import { post } from '../api/client'
import type { User } from '../api/types'

export const CONSENT_FACTS = [
  'Your photos and the food text you type go to Google. Its free Gemini service names the foods.',
  'Google may use them to improve its products, and people may review them.',
  'Please keep faces, names and private things out of the photo.',
  'Google does not get your name, email, weight or health answers. We do not keep your photos.',
]

export function useConsent() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (agree: boolean) => post<{ user: User }>('/auth/ai-consent', { agree }),
    onSuccess: ({ user }) => client.setQueryData(['me'], user),
  })
}
