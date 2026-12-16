<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { AccountIdentity } from '@/services/accountIdentity'

const props = defineProps<{
  identity: AccountIdentity
  tenantName: string | null
  roles: string[]
}>()

const emit = defineEmits<{
  logout: []
}>()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const logoutButton = ref<HTMLButtonElement | null>(null)
const open = ref(false)

const roleLabel = computed(() => {
  const labels: Record<string, string> = {
    admin: 'Administrateur',
    member: 'Membre',
    viewer: 'Lecture seule',
  }
  return props.roles.map((role) => labels[role] ?? role).join(', ')
})

const close = (restoreFocus = false): void => {
  open.value = false
  if (restoreFocus) void nextTick(() => trigger.value?.focus())
}

const toggle = (): void => {
  open.value = !open.value
  if (open.value) void nextTick(() => logoutButton.value?.focus())
}

const handleDocumentPointer = (event: PointerEvent): void => {
  if (open.value && event.target instanceof Node && !root.value?.contains(event.target)) {
    close()
  }
}

const handleDocumentKeydown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close(true)
  }
}

const requestLogout = (): void => {
  close()
  emit('logout')
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointer)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointer)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<template>
  <div ref="root" class="account-menu">
    <button
      ref="trigger"
      type="button"
      class="account-menu__trigger"
      aria-haspopup="menu"
      :aria-expanded="open"
      aria-controls="account-menu-panel"
      :aria-label="`Ouvrir le menu du compte ${identity.displayName}`"
      :title="identity.displayName"
      @click="toggle"
    >
      <span class="account-menu__avatar" aria-hidden="true">{{ identity.initials }}</span>
    </button>

    <div
      v-if="open"
      id="account-menu-panel"
      class="account-menu__panel"
      role="menu"
      aria-label="Menu du compte"
    >
      <div class="account-menu__identity">
        <strong>{{ identity.displayName }}</strong>
        <span v-if="identity.email">{{ identity.email }}</span>
        <span v-else-if="identity.preferredUsername">{{ identity.preferredUsername }}</span>
      </div>
      <div v-if="tenantName" class="account-menu__tenant">
        <span>{{ tenantName }}</span>
        <small v-if="roleLabel">{{ roleLabel }}</small>
      </div>
      <button
        ref="logoutButton"
        type="button"
        class="account-menu__logout"
        role="menuitem"
        @click="requestLogout"
      >
        Se déconnecter
      </button>
    </div>
  </div>
</template>

<style scoped>
.account-menu {
  position: relative;
}

.account-menu__trigger {
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--color-primary-dark);
}

.account-menu__trigger:hover,
.account-menu__trigger[aria-expanded='true'] {
  background: var(--color-accent-soft);
}

.account-menu__trigger:focus-visible,
.account-menu__logout:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.account-menu__avatar {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--color-primary) 32%, var(--color-border));
  border-radius: inherit;
  background: color-mix(in srgb, var(--color-primary) 12%, var(--color-surface));
  font-size: 0.76rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.account-menu__panel {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: min(280px, calc(100vw - 24px));
  padding: 10px;
  display: grid;
  gap: 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
  color: var(--color-text-primary);
}

.account-menu__identity,
.account-menu__tenant {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
}

.account-menu__identity span,
.account-menu__tenant small {
  overflow: hidden;
  color: var(--color-text-tertiary);
  font-size: 0.78rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-menu__tenant {
  border-top: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
}

.account-menu__logout {
  width: 100%;
  min-height: 40px;
  padding: 9px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-danger, #9f2d2d);
  font: inherit;
  font-weight: 700;
  text-align: left;
}

.account-menu__logout:hover {
  background: color-mix(in srgb, currentColor 9%, transparent);
}

@media (max-width: 720px) {
  .account-menu__panel {
    position: fixed;
    top: 66px;
    right: 12px;
  }
}
</style>
