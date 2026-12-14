import type { ChatEvent, ChatEventName } from '../types/chat.ts'

const eventNames = new Set<ChatEventName>([
  'started',
  'progress',
  'text_delta',
  'tool_started',
  'tool_finished',
  'proposal',
  'completed',
  'error',
])

export const parseChatSseBlock = (block: string): ChatEvent | null => {
  let eventName: string | null = null
  const dataLines: string[] = []

  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) eventName = line.slice(6).trim()
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
  }

  if (!eventName || !eventNames.has(eventName as ChatEventName) || dataLines.length === 0) {
    return null
  }

  const parsed = JSON.parse(dataLines.join('\n')) as ChatEvent
  if (parsed.event !== eventName) return null
  return parsed
}

export const consumeChatSse = async (
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatEvent) => void,
): Promise<void> => {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const dispatch = (block: string): boolean => {
    const event = parseChatSseBlock(block)
    if (!event) return false
    onEvent(event)
    return event.event === 'completed' || event.event === 'error'
  }

  while (true) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const blocks = buffer.split(/\r?\n\r?\n/)
    buffer = blocks.pop() ?? ''
    for (const block of blocks) {
      if (dispatch(block)) {
        await reader.cancel()
        return
      }
    }
    if (done) break
  }

  dispatch(buffer)
}
