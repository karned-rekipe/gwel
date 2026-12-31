type Entry = {
  key: string
  controller: AbortController
  consumers: number
  started: boolean
  task: (signal: AbortSignal) => Promise<Blob>
  resolve: (value: Blob) => void
  reject: (reason: unknown) => void
  promise: Promise<Blob>
}

/** Deduplicate only concurrent requests with the same authorization context. */
export class ImageRequestPool {
  private readonly entries = new Map<string, Entry>()
  private readonly queue: Entry[] = []
  private readonly maxConcurrent: number
  private active = 0

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent
  }

  acquire(key: string, task: (signal: AbortSignal) => Promise<Blob>) {
    let entry = this.entries.get(key)
    if (!entry) {
      let resolve!: (value: Blob) => void
      let reject!: (reason: unknown) => void
      const promise = new Promise<Blob>((accept, fail) => { resolve = accept; reject = fail })
      entry = { key, task, resolve, reject, promise, controller: new AbortController(), consumers: 0, started: false }
      this.entries.set(key, entry)
      this.queue.push(entry)
    }
    entry.consumers += 1
    const current = entry
    let released = false
    this.drain()
    return {
      promise: current.promise,
      release: () => {
        if (released) return
        released = true
        current.consumers -= 1
        if (current.consumers !== 0 || this.entries.get(key) !== current) return
        this.entries.delete(key)
        current.controller.abort()
        if (!current.started) {
          const index = this.queue.indexOf(current)
          if (index >= 0) this.queue.splice(index, 1)
          current.reject(new DOMException('Image request cancelled', 'AbortError'))
        }
      },
    }
  }

  private drain(): void {
    while (this.active < this.maxConcurrent && this.queue.length) {
      const entry = this.queue.shift()!
      entry.started = true
      this.active += 1
      void Promise.resolve().then(() => entry.task(entry.controller.signal))
        .then(entry.resolve, entry.reject)
        .finally(() => {
          if (this.entries.get(entry.key) === entry) this.entries.delete(entry.key)
          this.active -= 1
          this.drain()
        })
    }
  }
}
