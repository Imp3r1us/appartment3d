import type { Plan } from './plan/types'

// Talks to the processing API (../api). The server can be changed in the app
// (saved in this browser), e.g. to a Colab or cloud GPU URL; otherwise it is
// VITE_API_URL at build time, or the Vite dev proxy.
const SERVER_KEY = 'appartment3d-server'

export const getServer = () => localStorage.getItem(SERVER_KEY) || import.meta.env.VITE_API_URL || ''
export const setServer = (url: string) =>
  url ? localStorage.setItem(SERVER_KEY, url.replace(/\/+$/, '')) : localStorage.removeItem(SERVER_KEY)

const KEY_KEY = 'appartment3d-key'
export const getKey = () => localStorage.getItem(KEY_KEY) || ''
export const setKey = (k: string) => (k ? localStorage.setItem(KEY_KEY, k) : localStorage.removeItem(KEY_KEY))
const authHeaders = (): Record<string, string> => (getKey() ? { 'X-Access-Key': getKey() } : {})

const base = () => `${getServer()}/api`

/** On the hosted site (GitHub Pages) there is no API unless a server URL is set. */
export const hasServer = () => !!getServer() || import.meta.env.DEV

function errorText(status: number, body: string) {
  if (status === 401) return 'Wrong or missing access key (see "Processing server").'
  if (status === 429) {
    try {
      return JSON.parse(body).detail
    } catch {
      return 'Daily limit reached'
    }
  }
  if (status === 404 || status === 405 || /<html/i.test(body))
    return 'No processing server answered. Set the server URL under "Processing server".'
  return body || `Error ${status}`
}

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
    xhr.open('POST', `${base()}/jobs`)
    for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onUpload?.(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(errorText(xhr.status, xhr.responseText))))
    xhr.onerror = () => reject(new Error('Could not reach the processing server'))
    const form = new FormData()
    form.append('video', file)
    xhr.send(form)
  })
}

export async function getJob(id: string): Promise<Job> {
  const r = await fetch(`${base()}/jobs/${id}`, { headers: authHeaders() })
  if (!r.ok) throw new Error(errorText(r.status, await r.text()))
  return r.json()
}

export async function getPlan(id: string): Promise<Plan> {
  const r = await fetch(`${base()}/jobs/${id}/plan`, { headers: authHeaders() })
  if (!r.ok) throw new Error(errorText(r.status, await r.text()))
  return r.json()
}
