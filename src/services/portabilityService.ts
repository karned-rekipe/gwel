import { appConfig } from '@/config/env'
import { ApiClientError, buildAuthorizedHeaders, createHttpClient } from './http'
import { portabilityGrantHeaders, trustedPortabilityDownloadUrl } from './portabilityUrl'

export type PortabilityKind = 'export' | 'import'
export type CollisionStrategy = 'reject' | 'merge' | 'replace_empty_tenant'
export type PortabilityStatus =
  | 'queued' | 'inventory' | 'building' | 'validating' | 'dry_run_ready'
  | 'confirmation_required' | 'applying' | 'completed' | 'failed'
  | 'cancelled' | 'deleting' | 'deleted'

export interface PortabilityJob {
  id: string
  kind: PortabilityKind
  status: PortabilityStatus
  created_at: string
  expires_at: string
  archive_sha256: string | null
  archive_size_bytes: number | null
  report: Record<string, unknown>
  error_code: string | null
}

const baseUrl = appConfig.services.tenantPortabilityApiBaseUrl
const client = createHttpClient(baseUrl, 120_000)
const jobId = (id: string): string => encodeURIComponent(id)
const MAX_BUFFERED_DOWNLOAD_BYTES = 100 * 1024 * 1024

interface SaveHandle {
  createWritable(): Promise<WritableStream<Uint8Array>>
}

type PickerWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<SaveHandle>
}


export const portabilityService = {
  async list(offset = 0): Promise<PortabilityJob[]> {
    return (await client.get<PortabilityJob[]>('/v1/jobs', { params: { limit: 100, offset } })).data
  },
  async createExport(): Promise<PortabilityJob> {
    return (await client.post<PortabilityJob>('/v1/exports')).data
  },
  async signingKey(): Promise<{ algorithm: string, public_key: string, fingerprint: string }> {
    return (await client.get<{ algorithm: string, public_key: string, fingerprint: string }>('/v1/signing-key')).data
  },
  async upload(file: File, trustedPublicKey?: string): Promise<PortabilityJob> {
    return (await client.post<PortabilityJob>('/v1/imports', file, {
      headers: { 'Content-Type': 'application/gzip', ...(trustedPublicKey ? { 'X-Rekipe-Trusted-Signing-Key': trustedPublicKey } : {}) },
      timeout: 0,
    })).data
  },
  async confirm(job: PortabilityJob, tenantId: string, strategy: CollisionStrategy, signerFingerprint?: string): Promise<void> {
    if (!job.archive_sha256) throw new Error('L’archive doit être analysée avant confirmation.')
    await client.post(`/v1/imports/${jobId(job.id)}/confirm`, {
      collision_strategy: strategy,
      confirmation: `IMPORT ${tenantId} ${job.archive_sha256}`,
      expected_archive_sha256: job.archive_sha256,
      ...(signerFingerprint ? { expected_signer_fingerprint: signerFingerprint } : {}),
    })
  },
  async cancel(job: PortabilityJob): Promise<void> {
    await client.post(`/v1/jobs/${jobId(job.id)}/cancel`)
  },
  async remove(job: PortabilityJob): Promise<void> {
    await client.delete(`/v1/${job.kind === 'export' ? 'exports' : 'imports'}/${jobId(job.id)}`)
  },
  async resume(job: PortabilityJob): Promise<void> {
    await client.post(`/v1/imports/${jobId(job.id)}/resume`)
  },
  async download(job: PortabilityJob): Promise<void> {
    const name = `rekipe-${job.id.replace(/[^a-zA-Z0-9-]/g, '')}.tar.gz`
    const picker = (window as PickerWindow).showSaveFilePicker
    let handle: SaveHandle | undefined
    if (picker) {
      try {
        handle = await picker.call(window, { suggestedName: name })
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        throw reason
      }
    } else if (job.archive_size_bytes === null || job.archive_size_bytes > MAX_BUFFERED_DOWNLOAD_BYTES) {
      throw new Error('Cet export nécessite un navigateur capable d’enregistrer un fichier volumineux.')
    }
    const grant = await client.post<{ url: string, expires: number, signature: string }>(`/v1/exports/${jobId(job.id)}/download-grant`)
    const url = trustedPortabilityDownloadUrl(grant.data.url, baseUrl, window.location.origin)
    const response = await fetch(url, {
      headers: { ...await buildAuthorizedHeaders(), ...portabilityGrantHeaders(grant.data) },
      credentials: 'omit', cache: 'no-store',
    })
    if (!response.ok) throw new ApiClientError('Le téléchargement a échoué.', response.status)
    if (handle) {
      if (!response.body) throw new Error('Le téléchargement est indisponible dans ce navigateur.')
      await response.body.pipeTo(await handle.createWritable())
      return
    }
    const declaredLength = Number(response.headers.get('content-length'))
    if (!Number.isFinite(declaredLength) || declaredLength <= 0 || declaredLength > MAX_BUFFERED_DOWNLOAD_BYTES) {
      await response.body?.cancel()
      throw new Error('Cet export nécessite un navigateur capable d’enregistrer un fichier volumineux.')
    }
    const objectUrl = URL.createObjectURL(await response.blob())
    try {
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = name
      link.click()
    } finally {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    }
  },
}
