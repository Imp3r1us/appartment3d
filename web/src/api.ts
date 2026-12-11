import type { Plan } from './plan/types'

// Talks to the processing API (../api). The base URL can point to a remote GPU
// server; by default it goes through the Vite dev proxy.
const BASE = import.meta.env.VITE_API_URL ?? '/api'

export interface Job {
  id: string
  status: 'queued' | 'running' | 'done' | 'failed'
  step: string
  progress: number
  error?: string
}

export async function uploadVideo(file: File, onUpload?: (fraction: number) => void): Promise<Job> {
  // XHR so we can report upload progress for large videos.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE}/jobs`)
    xhr.upload.onprogress = (e) => e.lengthComputable && onUpload?.(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(xhr.responseText || xhr.statusText)))
    xhr.onerror = () => reject(new Error('Could not reach the processing server'))
    const form = new FormData()
    form.append('video', file)
    xhr.send(form)
  })
}

export async function getJob(id: string): Promise<Job> {
  const r = await fetch(`${BASE}/jobs/${id}`)
  if (!r.ok) throw new Error(await r.text())
  return r.json()
}

export async function getPlan(id: string): Promise<Plan> {
  const r = await fetch(`${BASE}/jobs/${id}/plan`)
  if (!r.ok) throw new Error(await r.text())
  return r.json()
}
