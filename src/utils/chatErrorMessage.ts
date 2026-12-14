import type { ChatEvent, ProposalStatus } from '@/types/chat'

export const uncertainResultMessage = 'Je ne peux pas confirmer que la modification a été enregistrée. Vérifiez le planning avant de réessayer, pour éviter un doublon.'

const interruptedActionMessage = 'La préparation de cette action s’est interrompue avant la confirmation. Rien n’a été modifié. Reformulez en précisant la recette, le jour et le repas concernés.'

const expiredProposalMessage = 'Cette confirmation est restée en attente trop longtemps et a expiré. Rien n’a été modifié. Redemandez l’action pour obtenir une nouvelle confirmation.'

const staleProposalMessage = 'Le planning a changé depuis cette proposition. Rien n’a été modifié. Redemandez l’action pour repartir du planning actuel.'

export const chatUserFacingMessage = (value: string): string => {
  const normalized = value.toLocaleLowerCase('fr-FR')
  if (
    normalized.includes('résultat mcp incertain')
    || normalized.includes("l'écriture ne sera pas rejouée")
    || normalized.includes('aucun retry automatique')
  ) return uncertainResultMessage
  if (normalized.includes('ce seul json') || normalized.includes('observations récentes')) {
    return 'Je n’ai pas réussi à comprendre cette demande. Reformulez-la simplement et je réessaierai.'
  }
  return value
}

export const chatStreamErrorMessage = (event: ChatEvent): string => {
  const code = String(event.data.code ?? '')
  const rawMessage = String(event.data.message ?? '').trim()
  if (code === 'execution_in_doubt' || rawMessage.toLocaleLowerCase('fr-FR').includes('mcp')) {
    return uncertainResultMessage
  }
  if (code === 'proposal_expired') return expiredProposalMessage
  if (code === 'proposal_conflict') return staleProposalMessage
  if (
    rawMessage
    && rawMessage !== 'Le tour conversationnel a échoué'
    && rawMessage !== 'Je n’ai pas pu terminer cette demande.'
  ) return chatUserFacingMessage(rawMessage)
  return interruptedActionMessage
}

export const proposalFailureMessage = (
  status: ProposalStatus,
  rawMessage = '',
): string => {
  if (status === 'in_doubt') return uncertainResultMessage
  if (status === 'expired') return expiredProposalMessage
  if (status === 'stale') return staleProposalMessage
  const message = rawMessage.trim()
  if (message && !message.startsWith('Request failed with status code')) {
    return chatUserFacingMessage(message)
  }
  return interruptedActionMessage
}
