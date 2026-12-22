<script setup lang="ts">
import { computed } from 'vue'
import { useScreenWakeLock } from '@/composables/useScreenWakeLock'

const props = withDefaults(defineProps<{
  autoEnable?: boolean
  showLabel?: boolean
}>(), {
  autoEnable: true,
  showLabel: false,
})

const {
  errorMessage,
  isActive,
  isSupported,
  secureContext,
  status,
  toggle,
} = useScreenWakeLock(props.autoEnable)

const accessibleLabel = computed(() => {
  if (isActive.value) return 'Maintien de l’écran actif'
  if (!isSupported.value) return 'Maintien de l’écran indisponible'
  if (status.value === 'error') return 'Réessayer le maintien de l’écran'
  if (status.value === 'activating') return 'Activation du maintien de l’écran'
  return 'Garder l’écran allumé'
})

const visibleLabel = computed(() => {
  if (isActive.value) return 'Écran allumé'
  if (!isSupported.value) return 'Écran indisponible'
  if (status.value === 'activating') return 'Activation…'
  return 'Garder l’écran allumé'
})

const hint = computed(() => {
  if (!secureContext) return 'Disponible lorsque Rekipe est ouvert en HTTPS.'
  if (!isSupported.value) return 'Ce navigateur ne prend pas en charge cette fonction.'
  return errorMessage.value ?? accessibleLabel.value
})
</script>

<template>
  <button
    type="button"
    class="screen-wake-lock"
    :class="{
      'screen-wake-lock--active': isActive,
      'screen-wake-lock--activating': status === 'activating',
      'screen-wake-lock--error': status === 'error',
      'screen-wake-lock--labeled': showLabel,
    }"
    :aria-pressed="isActive"
    :aria-label="accessibleLabel"
    :disabled="!isSupported"
    :title="hint"
    @click="toggle"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.75" y="5.25" width="14.5" height="11.5" rx="2.25" />
      <path d="M7 20h6M10 16.75V20" />
      <circle cx="18.25" cy="6" r="2.15" />
      <path class="screen-wake-lock__rays" d="M18.25 1.75v1.1M18.25 9.15v1.1M22.5 6h-1.1M15.1 6H14M21.25 3l-.8.8M16.05 8.2l-.8.8M21.25 9l-.8-.8M16.05 3.8l-.8-.8" />
      <path v-if="!isSupported" class="screen-wake-lock__slash" d="M3 3l18 18" />
    </svg>
    <span v-if="showLabel">{{ visibleLabel }}</span>
  </button>
</template>

<style scoped>
.screen-wake-lock {
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border));
  border-radius: var(--radius-full);
  background: color-mix(in srgb, #fff 88%, transparent);
  color: var(--color-primary-dark);
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 750;
  white-space: nowrap;
  transition: background var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.screen-wake-lock--labeled {
  width: auto;
  min-width: 40px;
  padding: 0 13px;
}

.screen-wake-lock svg {
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.65;
}

.screen-wake-lock:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--color-primary) 52%, var(--color-border));
  background: var(--color-accent-soft);
  transform: translateY(-1px);
}

.screen-wake-lock:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}

.screen-wake-lock--active {
  border-color: #52705d;
  background: #edf4ef;
  color: #365342;
}

.screen-wake-lock--error { color: var(--color-danger); }
.screen-wake-lock:disabled { cursor: not-allowed; opacity: 0.48; }
.screen-wake-lock__slash { stroke-width: 2.2; }

.screen-wake-lock--activating .screen-wake-lock__rays {
  transform-origin: 18.25px 6px;
  animation: screen-wake-lock 900ms linear infinite;
}

@keyframes screen-wake-lock {
  to { transform: rotate(360deg); }
}
</style>
