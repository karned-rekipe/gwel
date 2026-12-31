import { onMounted, onUnmounted, ref } from 'vue'

export const useCurrentTime = () => {
  const now = ref(Date.now())
  let interval: ReturnType<typeof setInterval> | undefined
  const refresh = () => { now.value = Date.now() }
  onMounted(() => {
    refresh()
    interval = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
  })
  onUnmounted(() => {
    clearInterval(interval)
    document.removeEventListener('visibilitychange', refresh)
  })
  return now
}
