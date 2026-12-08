async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${r.status})`)
  return data as T
}

export const api = {
  decide: (week: string, id: string, accept: boolean) => send('POST', `api/proposals/${week}/${id}`, { accept }),
  saveRaces: (races: unknown[]) => send('PUT', 'api/races', races),
  saveSettings: (patch: Record<string, unknown>) => send('PUT', 'api/settings', patch),
  addActivity: (a: Record<string, unknown>) => send('POST', 'api/activities', a),
  deleteActivity: (id: string) => send('DELETE', `api/activities/${id}`),
  sync: () => send<{ written: number }>('POST', 'api/sync', {}),
}
