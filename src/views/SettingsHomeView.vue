<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

interface SettingsCard {
  to: { name: string }
  icon: string
  title: string
  description: string
}

interface SettingsGroup {
  title: string
  description: string
  cards: SettingsCard[]
}

const tenantSession = useTenantSessionStore()

const groups = computed<SettingsGroup[]>(() => [
  {
    title: 'Compte',
    description: 'Les accès à votre foyer et les habitudes de chacun.',
    cards: [
      ...(tenantSession.isAdmin ? [{
        to: { name: 'settings-users' },
        icon: 'C',
        title: 'Comptes et accès',
        description: 'Gérer les comptes, les rôles et les invitations.',
      }, {
        to: { name: 'settings-data' },
        icon: 'D',
        title: 'Mes données',
        description: 'Exporter ou importer les données de votre foyer.',
      }] : []),
      {
        to: { name: 'planning-settings-habits' },
        icon: 'H',
        title: 'Habitudes',
        description: 'Configurer les habitudes de repas de chaque personne.',
      },
    ],
  },
  {
    title: 'Recettes',
    description: 'Le catalogue et son organisation.',
    cards: [
      {
        to: { name: 'ingredients-home' },
        icon: 'I',
        title: 'Ingrédients',
        description: 'Consulter et enrichir le catalogue des ingrédients.',
      },
      {
        to: { name: 'equipment-home' },
        icon: 'É',
        title: 'Équipements',
        description: 'Gérer le matériel utilisé dans les recettes.',
      },
      {
        to: { name: 'settings-groups' },
        icon: 'G',
        title: 'Groupes',
        description: 'Organiser les ingrédients par grandes familles.',
      },
      {
        to: { name: 'tags-home' },
        icon: 'T',
        title: 'Tags',
        description: 'Administrer les filtres associés aux recettes.',
      },
      {
        to: { name: 'settings-maintenance' },
        icon: 'M',
        title: 'Maintenance',
        description: 'Traiter les fiches incomplètes et les doublons.',
      },
    ],
  },
  {
    title: 'Planning',
    description: 'Les personnes, les présences et les moments des repas.',
    cards: [
      {
        to: { name: 'planning-settings-people' },
        icon: 'P',
        title: 'Personnes',
        description: 'Définir les membres du foyer et les invités réguliers.',
      },
      {
        to: { name: 'planning-settings-attendance' },
        icon: '✓',
        title: 'Présences aux repas',
        description: 'Indiquer qui est présent selon les semaines et les jours.',
      },
      {
        to: { name: 'planning-settings-vacations' },
        icon: 'V',
        title: 'Vacances scolaires',
        description: 'Choisir la zone et synchroniser le calendrier.',
      },
      {
        to: { name: 'planning-settings-meals' },
        icon: 'R',
        title: 'Repas',
        description: 'Configurer les créneaux, horaires et le fuseau du foyer.',
      },
    ],
  },
  {
    title: 'Courses',
    description: 'Le classement et les lieux d’achat.',
    cards: [
      {
        to: { name: 'settings-rayons' },
        icon: 'R',
        title: 'Rayons',
        description: 'Définir l’ordre utilisé dans les listes de courses.',
      },
      {
        to: { name: 'settings-suppliers' },
        icon: 'F',
        title: 'Fournisseurs',
        description: 'Gérer les magasins, producteurs et vendeurs.',
      },
    ],
  },
])
</script>

<template>
  <main class="settings-home">
    <header class="settings-home__header">
      <h1>Configuration</h1>
    </header>

    <section
      v-for="group in groups"
      :key="group.title"
      class="settings-home__group"
      :aria-labelledby="`settings-${group.title.toLowerCase()}`"
    >
      <header class="settings-home__group-header">
        <h2 :id="`settings-${group.title.toLowerCase()}`">{{ group.title }}</h2>
        <p>{{ group.description }}</p>
      </header>
      <div class="settings-home__grid">
        <RouterLink v-for="card in group.cards" :key="card.title" :to="card.to" class="settings-home__card">
          <span class="settings-home__icon" aria-hidden="true">{{ card.icon }}</span>
          <div>
            <h3>{{ card.title }}</h3>
            <p>{{ card.description }}</p>
          </div>
          <span class="settings-home__arrow" aria-hidden="true">→</span>
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.settings-home {
  max-width: var(--page-max-width);
  margin: 0 auto;
  padding: clamp(26px, 4vw, 52px) var(--page-gutter) 72px;
}

.settings-home__header { margin-bottom: 32px; }
.settings-home__header h1 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: clamp(2rem, 4vw, 3.25rem);
  font-weight: 760;
  letter-spacing: -0.05em;
  line-height: 0.98;
}

.settings-home__group + .settings-home__group { margin-top: 34px; }
.settings-home__group-header {
  display: grid;
  gap: 5px;
  margin-bottom: 14px;
}
.settings-home__group-header h2,
.settings-home__group-header p { margin: 0; }
.settings-home__group-header h2 {
  color: var(--color-primary-dark);
  font-size: 1.15rem;
}
.settings-home__group-header p {
  color: var(--color-text-secondary);
  font-size: 0.9rem;
}

.settings-home__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.settings-home__card {
  min-height: 118px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 14px;
  padding: 18px;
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
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
  color: var(--color-primary);
  font-size: 0.8rem;
  font-weight: 800;
}
.settings-home__card h3 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 1rem;
}
.settings-home__card p {
  margin: 6px 0 0;
  color: var(--color-text-secondary);
  font-size: 0.88rem;
  line-height: 1.45;
}
.settings-home__arrow {
  color: var(--color-text-tertiary);
  font-size: 1.2rem;
}

@media (max-width: 760px) {
  .settings-home { padding-inline: 12px; }
  .settings-home__grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
