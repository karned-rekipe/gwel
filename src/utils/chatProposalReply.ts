export type ProposalReplyIntent = 'confirm' | 'cancel' | null

const normalizeReply = (value: string): string => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('fr-FR')
  .replace(/[’']/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ')

const confirmReplies = new Set([
  'oui',
  'ok',
  'okay',
  'oui ok',
  'd accord',
  'je confirme',
  'confirme',
  'vas y',
  'go',
])

const cancelReplies = new Set([
  'non',
  'annule',
  'annuler',
  'je refuse',
  'laisse tomber',
])

export const proposalReplyIntent = (value: string): ProposalReplyIntent => {
  const normalized = normalizeReply(value)
  if (confirmReplies.has(normalized)) return 'confirm'
  if (cancelReplies.has(normalized)) return 'cancel'
  return null
}
