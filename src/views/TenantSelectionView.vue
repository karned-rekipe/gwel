<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

const route = useRoute()
const router = useRouter()
const tenantSession = useTenantSessionStore()

const destination = computed(() => {
  const redirect = route.query.redirect
  return typeof redirect === 'string'
    && redirect.startsWith('/')
    && !redirect.startsWith('//')
    && !redirect.startsWith('/tenants')
    ? redirect
    : '/'
})

const selectTenant = async (tenantId: string): Promise<void> => {
  tenantSession.switchTenant(tenantId)
  await router.replace(destination.value)
}
</script>

<template>
  <main class="tenant-selection">
    <section class="tenant-selection__panel" aria-labelledby="tenant-selection-title">
      <p class="tenant-selection__eyebrow">Vos espaces Rekipe</p>
      <h1 id="tenant-selection-title">Choisissez votre foyer</h1>
      <p class="tenant-selection__intro">
        Chaque espace conserve ses recettes, ses plannings et ses courses séparément.
      </p>

      <ul class="tenant-selection__list">
        <li v-for="tenant in tenantSession.tenants" :key="tenant.tenant_id">
          <button type="button" @click="selectTenant(tenant.tenant_id)">
            <span class="tenant-selection__mark" aria-hidden="true">
              {{ tenant.name.slice(0, 1).toUpperCase() }}
            </span>
            <span class="tenant-selection__identity">
              <strong>{{ tenant.name }}</strong>
              <small>{{ tenant.roles.includes('admin') ? 'Administrateur' : 'Membre' }}</small>
            </span>
            <span class="tenant-selection__arrow" aria-hidden="true">→</span>
          </button>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.tenant-selection {
  min-height: calc(100vh - 64px);
  display: grid;
  place-items: center;
  padding: clamp(32px, 8vw, 80px) 20px;
}

.tenant-selection__panel {
  width: min(100%, 680px);
  padding: clamp(28px, 6vw, 52px);
  border: 1px solid color-mix(in srgb, var(--color-primary) 16%, var(--color-border));
  border-radius: 28px;
  background: color-mix(in srgb, var(--color-surface) 94%, transparent);
  box-shadow: var(--shadow-lg);
}

.tenant-selection__eyebrow {
  margin: 0 0 8px;
  color: var(--color-primary-dark);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.tenant-selection h1,
.tenant-selection p {
  margin-top: 0;
}

.tenant-selection h1 {
  margin-bottom: 12px;
  color: var(--color-text-primary);
  font-size: clamp(2rem, 6vw, 3.2rem);
  letter-spacing: -0.045em;
  line-height: 1;
}

.tenant-selection__intro {
  margin-bottom: 30px;
  color: var(--color-text-secondary);
  line-height: 1.6;
}

.tenant-selection__list {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tenant-selection__list button {
  width: 100%;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 16px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 18px;
  background: var(--color-background);
  color: var(--color-text-primary);
  text-align: left;
  cursor: pointer;
  transition: border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
}

.tenant-selection__list button:hover,
.tenant-selection__list button:focus-visible {
  border-color: color-mix(in srgb, var(--color-primary) 56%, var(--color-border));
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.tenant-selection__mark {
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-primary) 14%, var(--color-surface));
  color: var(--color-primary-dark);
  font-weight: 850;
}

.tenant-selection__identity {
  display: grid;
  gap: 4px;
}

.tenant-selection__identity small {
  color: var(--color-text-secondary);
}

.tenant-selection__arrow {
  color: var(--color-primary-dark);
  font-size: 1.35rem;
}

@media (max-width: 520px) {
  .tenant-selection {
    align-items: start;
    padding: 24px 12px;
  }

  .tenant-selection__panel {
    padding: 24px 18px;
    border-radius: 22px;
  }
}
</style>
