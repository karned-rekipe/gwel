<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

const tenantSession = useTenantSessionStore()

const cards = computed(() => [
  ...(tenantSession.isAdmin ? [{
    to: { name: 'settings-users' },
    icon: 'U',
    title: 'Utilisateurs',
    description: 'Gérer les membres, les rôles et les invitations de ce foyer.',
  }] : []),
  {
    to: { name: 'settings-groups' },
    icon: 'G',
    title: 'Groupes',
    description: 'Organiser les ingrédients par grandes familles.',
  },
  {
    to: { name: 'settings-rayons' },
    icon: 'R',
    title: 'Rayons',
    description: 'Définir l’ordre et les libellés utilisés pour les courses.',
  },
  {
    to: { name: 'settings-suppliers' },
    icon: 'F',
    title: 'Fournisseurs',
    description: 'Gérer les magasins, producteurs et vendeurs en ligne.',
  },
  {
    to: { name: 'settings-maintenance' },
    icon: 'M',
    title: 'Maintenance',
    description: 'Enrichir le catalogue et traiter les ingrédients en doublon.',
  },
  {
    to: { name: 'tags-home' },
    icon: 'T',
    title: 'Tags',
    description: 'Administrer les filtres éditoriaux associés aux recettes.',
  },
])
</script>

<template>
  <main class="settings-home">
    <header class="settings-home__header">
      <p>Réglages</p>
      <h1>Configuration</h1>
    </header>

    <section class="settings-home__grid" aria-label="Rubriques de configuration">
      <RouterLink v-for="card in cards" :key="card.title" :to="card.to" class="settings-home__card">
        <span class="settings-home__icon" aria-hidden="true">{{ card.icon }}</span>
        <div>
          <h2>{{ card.title }}</h2>
          <p>{{ card.description }}</p>
        </div>
        <span class="settings-home__arrow" aria-hidden="true">→</span>
      </RouterLink>
    </section>
  </main>
</template>

<style scoped>
.settings-home {
  max-width: var(--page-max-width);
  margin: 0 auto;
  padding: clamp(26px, 4vw, 52px) var(--page-gutter) 72px;
}

.settings-home__header {
  margin-bottom: 26px;
}

.settings-home__header p,
.settings-home__header h1 {
  margin: 0;
}

.settings-home__header p {
  margin-bottom: 8px;
  color: var(--color-primary);
  font-size: 0.76rem;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.settings-home__header h1 {
  color: var(--color-text-primary);
  font-size: clamp(2rem, 4vw, 3.25rem);
  font-weight: 760;
  letter-spacing: -0.05em;
  line-height: 0.98;
}

.settings-home__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.settings-home__card {
  min-height: 170px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 14px;
  padding: 22px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  color: inherit;
  text-decoration: none;
  transition: border-color var(--transition-base), box-shadow var(--transition-base), transform var(--transition-base);
}

.settings-home__card:hover,
.settings-home__card:focus-visible {
  border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
  color: inherit;
  box-shadow: var(--shadow-md);
  text-decoration: none;
  transform: translateY(-2px);
}

.settings-home__card:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.settings-home__icon {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
  color: var(--color-primary);
  font-size: 0.86rem;
  font-weight: 800;
}

.settings-home__card h2 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 1.12rem;
}

.settings-home__card p {
  margin: 7px 0 0;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.settings-home__arrow {
  color: var(--color-text-tertiary);
  font-size: 1.2rem;
}

@media (max-width: 760px) {
  .settings-home {
    padding-inline: 12px;
  }

  .settings-home__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
