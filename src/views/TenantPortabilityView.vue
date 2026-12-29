<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SettingsNavigation from '@/components/settings/SettingsNavigation.vue'
import { confirmIdentity } from '@/services/auth'
import { ApiClientError } from '@/services/http'
import { portabilityCanConfirm, portabilityDomainName, portabilityEmptyImportReady, portabilityExternalSigner, portabilityFailureMessage, portabilityPreview, portabilityRecovery, portabilityReferenceAudit, portabilityRetentionDate, portabilitySignerConfirmed, portabilityStatus } from '@/services/portabilityPresentation'
import { portabilityService, type CollisionStrategy, type PortabilityJob } from '@/services/portabilityService'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

const session = useTenantSessionStore()
const jobs = ref<PortabilityJob[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const hasMore = ref(false)
const busy = ref(false)
const error = ref('')
const needsIdentity = ref(false)
const file = ref<File | null>(null)
const externalSource = ref(false)
const sourceKey = ref('')
const signingKey = ref<{ algorithm: string, public_key: string, fingerprint: string } | null>(null)
const signerAcknowledged = ref(false)
const pendingImport = ref<PortabilityJob | null>(null)
const importDialog = ref<HTMLDialogElement | null>(null)
const strategy = ref<CollisionStrategy>('reject')
const tenantId = computed(() => session.activeTenantId ?? '')
const preview = computed(() => pendingImport.value ? portabilityPreview(pendingImport.value.report) : [])
const needsAccountRemap = computed(() => pendingImport.value?.report.membership_remap_required === true)
const emptyImportReady = computed(() => portabilityEmptyImportReady(pendingImport.value?.report ?? {}))
const signer = computed(() => portabilityExternalSigner(pendingImport.value?.report ?? {}))
const sourceKeyValid = computed(() => /^[A-Za-z0-9_-]{43}$/.test(sourceKey.value.trim()))
const canConfirm = computed(() => portabilityCanConfirm(preview.value, pendingImport.value?.report ?? {}, strategy.value)
  && portabilitySignerConfirmed(pendingImport.value?.report ?? {}, signerAcknowledged.value))
const active = new Set(['queued', 'inventory', 'building', 'validating', 'applying'])
let timer: ReturnType<typeof setInterval> | undefined
let generation = 0

const message = (reason: unknown): string => {
  if (reason instanceof ApiClientError) {
    if (reason.status === 401) {
      needsIdentity.value = true
      return 'Confirmez votre identité, puis recommencez cette action.'
    }
    if (reason.status === 403) return 'Vous devez être administrateur de ce foyer.'
    if (reason.status === 409) return 'Cette opération a changé. Actualisez son état puis réessayez.'
    if (reason.status === 413) return 'Ce fichier est trop volumineux.'
  }
  return reason instanceof Error ? reason.message : 'Une erreur est survenue. Réessayez.'
}

const load = async (): Promise<void> => {
  const current = ++generation
  loading.value = true
  try {
    const result = await portabilityService.list()
    if (current === generation) {
      jobs.value = result
      hasMore.value = result.length === 100
      error.value = ''
      needsIdentity.value = false
    }
  } catch (reason) {
    if (current === generation) error.value = message(reason)
  } finally {
    if (current === generation) loading.value = false
  }
}

const loadMore = async (): Promise<void> => {
  if (loadingMore.value || !hasMore.value) return
  const current = generation
  loadingMore.value = true
  try {
    const result = await portabilityService.list(jobs.value.length)
    if (current !== generation) return
    const existing = new Set(jobs.value.map((job) => job.id))
    jobs.value.push(...result.filter((job) => !existing.has(job.id)))
    hasMore.value = result.length === 100
  } catch (reason) {
    if (current === generation) error.value = message(reason)
  } finally {
    loadingMore.value = false
  }
}

const run = async (action: () => Promise<unknown>): Promise<boolean> => {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  needsIdentity.value = false
  try {
    await action()
    await load()
    return true
  } catch (reason) {
    error.value = message(reason)
    return false
  } finally {
    busy.value = false
  }
}

const chooseFile = (event: Event): void => {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

const upload = async (): Promise<void> => {
  if (!file.value) return
  const selected = file.value
  const key = externalSource.value ? sourceKey.value.trim() : undefined
  if (externalSource.value && !sourceKeyValid.value) return
  if (await run(() => portabilityService.upload(selected, key))) {
    file.value = null
    sourceKey.value = ''
    externalSource.value = false
  }
}

const openImport = async (job: PortabilityJob): Promise<void> => {
  strategy.value = 'reject'
  signerAcknowledged.value = false
  pendingImport.value = job
  await nextTick()
  importDialog.value?.showModal()
}

const closeImport = (): void => {
  importDialog.value?.close()
  pendingImport.value = null
}

const confirmImport = async (): Promise<void> => {
  const job = pendingImport.value
  if (!job || !tenantId.value || !canConfirm.value) return
  if (await run(() => portabilityService.confirm(job, tenantId.value, strategy.value, signer.value.external ? signer.value.fingerprint ?? undefined : undefined))) {
    closeImport()
  }
}

const remove = async (job: PortabilityJob): Promise<void> => {
  if (!window.confirm('Supprimer ce fichier et son suivi ?')) return
  await run(() => portabilityService.remove(job))
}

watch(tenantId, () => {
  generation += 1
  jobs.value = []
  hasMore.value = false
  pendingImport.value = null
  file.value = null
  sourceKey.value = ''
  externalSource.value = false
  signingKey.value = null
  if (tenantId.value) void load()
})
onMounted(() => {
  void load()
  timer = setInterval(() => {
    if (!busy.value && !pendingImport.value && jobs.value.length <= 100 && jobs.value.some((job) => active.has(job.status))) void load()
  }, 4000)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
</script>

<template>
  <main class="portability">
    <SettingsNavigation />
    <header class="portability__header">
      <h1>Mes données</h1>
      <p>{{ session.activeTenant?.name }}</p>
    </header>
    <div v-if="error" class="portability__error" role="alert">
      <span>{{ error }}</span>
      <button v-if="needsIdentity" type="button" @click="confirmIdentity">Confirmer mon identité</button>
    </div>
    <section class="portability__panel">
      <h2>Exporter mon foyer</h2>
      <p>Récupérez une copie des données disponibles de votre foyer. Les données du chat ne sont pas incluses.</p>
      <button type="button" :disabled="busy" @click="run(() => portabilityService.createExport())">Créer un export</button>
      <button class="portability__secondary" type="button" :disabled="busy" @click="run(async () => { signingKey = await portabilityService.signingKey() })">Clé de cette installation</button>
      <div v-if="signingKey">
        <p>Pour importer ailleurs, transmettez cette clé par un canal indépendant du fichier.</p>
        <label>Clé publique <input :value="signingKey.public_key" readonly></label>
        <p>Empreinte : <code>{{ signingKey.fingerprint }}</code></p>
      </div>
    </section>
    <section class="portability__panel">
      <h2>Importer des données</h2>
      <p>Le fichier sera analysé avant toute modification.</p>
      <label><input v-model="externalSource" type="checkbox"> Ce fichier vient d’une autre installation ou d’un autre outil</label>
      <div v-if="externalSource">
        <label>Clé publique de la source <input v-model="sourceKey" type="text" autocomplete="off" spellcheck="false"></label>
        <p>Obtenez cette clé directement auprès de la source, par un autre canal que le fichier.</p>
      </div>
      <div class="portability__upload">
        <label>Fichier d’export <input type="file" accept=".gz,.tgz,application/gzip" @change="chooseFile"></label>
        <button type="button" :disabled="busy || !file || (externalSource && !sourceKeyValid)" @click="upload">Analyser le fichier</button>
      </div>
    </section>
    <section class="portability__panel" aria-labelledby="portability-jobs">
      <div class="portability__row"><h2 id="portability-jobs">Mes opérations</h2><button class="portability__secondary" type="button" :disabled="loading" @click="load">Actualiser</button></div>
      <p v-if="!jobs.length && !loading">Aucune opération pour le moment.</p>
      <ul v-else class="portability__list">
        <li v-for="job in jobs" :key="job.id" class="portability__job">
          <div>
            <strong>{{ job.kind === 'export' ? 'Export' : 'Import' }}</strong>
            <p>{{ new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(job.created_at)) }} · {{ portabilityStatus[job.status] ?? job.status }}</p>
            <p v-if="portabilityRetentionDate(job.expires_at)">Disponible jusqu’au {{ portabilityRetentionDate(job.expires_at) }}.</p>
            <p v-if="job.status === 'failed'">{{ portabilityFailureMessage(job.error_code) }}</p>
            <p v-if="job.kind === 'import' && job.status === 'completed' && portabilityReferenceAudit(job.report) === 'verified'">Les liens contrôlés du planning, des courses et des images internes ont été relus.</p>
            <p v-else-if="job.kind === 'import' && job.status === 'completed' && portabilityReferenceAudit(job.report) === 'unresolved'">Certaines références du foyer sont absentes. Vos données et votre historique ont été conservés.</p>
            <p v-if="job.report.writes_may_have_occurred && job.status === 'failed'">Certaines données peuvent déjà avoir été modifiées.</p>
            <div v-if="job.kind === 'import' && job.status === 'failed' && job.report.writes_may_have_occurred">
              <p v-if="portabilityRecovery(job.report).verified.length">Vérifié : {{ portabilityRecovery(job.report).verified.join(', ') }}.</p>
              <p v-if="portabilityRecovery(job.report).uncertain">Résultat à vérifier : {{ portabilityRecovery(job.report).uncertain }}.</p>
              <p v-if="portabilityRecovery(job.report).notStarted.length">Non commencé : {{ portabilityRecovery(job.report).notStarted.join(', ') }}.</p>
              <p>Les modifications déjà effectuées ne sont pas annulées automatiquement. Vérifiez vos données avant une nouvelle analyse.</p>
            </div>
            <details v-if="job.kind === 'export' && job.status === 'completed' && Array.isArray(job.report.domains)">
              <summary>Contenu de l’export</summary>
              <ul>
                <li v-for="entry in job.report.domains" :key="String(entry.domain)">
                  {{ portabilityDomainName(String(entry.domain)) }} · {{ entry.object_count }} éléments
                </li>
              </ul>
              <p>Les mots de passe et les données du chat ne sont pas inclus.</p>
            </details>
          </div>
          <div class="portability__actions">
            <button v-if="job.kind === 'export' && job.status === 'completed'" type="button" :disabled="busy" @click="run(() => portabilityService.download(job))">Télécharger</button>
            <button v-if="job.kind === 'import' && job.status === 'confirmation_required'" type="button" :disabled="busy" @click="openImport(job)">Voir l’analyse</button>
            <button v-if="job.kind === 'import' && job.status === 'failed'" class="portability__secondary" type="button" :disabled="busy" @click="run(() => portabilityService.resume(job))">Analyser à nouveau</button>
            <button v-if="['queued', 'inventory', 'building', 'validating', 'confirmation_required'].includes(job.status)" class="portability__secondary" type="button" :disabled="busy" @click="run(() => portabilityService.cancel(job))">Annuler</button>
            <button v-if="!active.has(job.status)" class="portability__secondary" type="button" :disabled="busy" @click="remove(job)">Supprimer</button>
          </div>
        </li>
      </ul>
      <button v-if="hasMore" class="portability__secondary" type="button" :disabled="loadingMore" @click="loadMore">Afficher plus</button>
    </section>
    <dialog v-if="pendingImport" ref="importDialog" class="portability__dialog" aria-labelledby="import-title" @cancel.prevent="closeImport" @click.self="closeImport">
        <h2 id="import-title">Vérifier l’import</h2>
        <div v-if="error" class="portability__error" role="alert">
          <span>{{ error }}</span>
          <button v-if="needsIdentity" type="button" @click="confirmIdentity">Confirmer mon identité</button>
        </div>
        <p v-if="pendingImport.report.previous_writes_may_have_occurred">Une tentative précédente a pu modifier des données. La nouvelle analyse ne les annule pas.</p>
        <p v-else>Les données ci-dessous ont été analysées. Rien n’a encore été modifié.</p>
        <template v-if="pendingImport.report.previous_writes_may_have_occurred">
          <p v-if="portabilityRecovery(pendingImport.report, true).verified.length">Précédemment vérifié : {{ portabilityRecovery(pendingImport.report, true).verified.join(', ') }}.</p>
          <p v-if="portabilityRecovery(pendingImport.report, true).uncertain">Résultat précédent à vérifier : {{ portabilityRecovery(pendingImport.report, true).uncertain }}.</p>
          <p v-if="portabilityRecovery(pendingImport.report, true).notStarted.length">Précédemment non commencé : {{ portabilityRecovery(pendingImport.report, true).notStarted.join(', ') }}.</p>
        </template>
        <ul v-if="preview.length">
          <li v-for="item in preview" :key="item.key">
            <strong>{{ item.domain }}</strong><template v-if="!item.household"> · {{ item.objects === null ? 'éléments analysés' : `${item.objects} éléments` }} · {{ item.conflicts === null ? 'conflits non détaillés' : `${item.conflicts} conflit(s)` }}</template>
            <p v-if="item.planned">{{ item.planned.create }} création(s) · {{ item.planned.update }} modification(s) en cas de fusion · {{ item.planned.unchanged }} sans changement</p>
            <p v-if="item.household">{{ item.household.nameChange ? 'Nom du foyer modifié' : 'Nom du foyer inchangé' }} · {{ item.household.membershipUpdates }} rôle(s) modifié(s) · {{ item.household.invitations }} invitation(s)</p>
            <p v-for="warning in item.warnings" :key="warning">{{ warning }}</p>
          </li>
        </ul>
        <p v-else>L’analyse détaillée est indisponible. Réessayez plus tard.</p>
        <fieldset>
          <legend>En cas de données déjà présentes</legend>
          <label><input v-model="strategy" type="radio" value="reject"> Refuser les conflits</label>
          <label><input v-model="strategy" type="radio" value="merge"> Fusionner et remplacer les éléments en conflit</label>
          <label><input v-model="strategy" type="radio" value="replace_empty_tenant" :disabled="!emptyImportReady"> Importer dans ce foyer neuf</label>
        </fieldset>
        <p v-if="strategy === 'replace_empty_tenant' && emptyImportReady">Votre compte administrateur sera conservé. Les autres personnes seront invitées et les réglages du fichier seront appliqués.</p>
        <p v-else-if="needsAccountRemap">Pour rapprocher les comptes de ce fichier, choisissez l’import dans un foyer neuf si cette option est disponible.</p>
        <div v-if="signer.external">
          <p>Empreinte de la source : <code>{{ signer.fingerprint ?? 'indisponible' }}</code></p>
          <label><input v-model="signerAcknowledged" type="checkbox" :disabled="!signer.fingerprint"> J’ai comparé cette empreinte avec celle transmise séparément par la source.</label>
        </div>
        <p v-if="!canConfirm">L’analyse complète et la vérification de la source sont nécessaires pour confirmer l’import.</p>
        <p v-else>Ces chiffres correspondent à l’analyse actuelle et seront vérifiés avant l’import.</p>
        <div class="portability__actions">
          <button class="portability__secondary" type="button" @click="closeImport">Retour</button>
          <button type="button" :disabled="busy || !canConfirm" @click="confirmImport">Confirmer l’import</button>
        </div>
    </dialog>
  </main>
</template>

<style scoped>
.portability { max-width: 920px; margin: auto; padding: 32px var(--page-gutter) 80px; }
.portability__header { margin: 20px 0 28px; }
h1 { margin: 0; font-size: clamp(2rem, 5vw, 3rem); letter-spacing: -.04em; }
h2 { margin: 0; font-size: 1.15rem; }
p { color: var(--color-text-secondary); line-height: 1.5; }
code { overflow-wrap: anywhere; }
.portability__panel input[type="text"], .portability__panel input[readonly] { max-width: 100%; width: 100%; }
.portability__panel { padding: 22px; margin: 14px 0; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }
.portability__row, .portability__job, .portability__upload, .portability__actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.portability__upload label { display: grid; gap: 8px; }
button { border: 0; border-radius: var(--radius-md); padding: 10px 15px; background: var(--color-primary); color: white; font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { opacity: .5; cursor: not-allowed; }
.portability__secondary { border: 1px solid var(--color-border); color: var(--color-text-primary); background: transparent; }
.portability__list { list-style: none; padding: 0; margin: 18px 0 0; }
.portability__job { border-top: 1px solid var(--color-border); padding: 16px 0; }
.portability__job p { margin: 4px 0; font-size: .9rem; }
.portability__error { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 14px; border: 1px solid #b5473b; border-radius: var(--radius-md); }
.portability__dialog { width: min(calc(100% - 32px), 620px); max-height: 90vh; overflow: auto; padding: 24px; border: 0; border-radius: var(--radius-lg); background: var(--color-surface); }
.portability__dialog::backdrop { background: #0008; }
.portability__dialog fieldset { display: grid; gap: 10px; border: 1px solid var(--color-border); border-radius: var(--radius-md); margin: 16px 0; }
.portability__dialog label { display: flex; gap: 8px; }
</style>
