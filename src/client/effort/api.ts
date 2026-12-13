/**
 * Model-directory adapter for the effort slider, across host generations.
 *
 * The model menu moved its data three times, so this module resolves the verbs
 * the slider needs by *capability*, one generation at a time, newest first:
 *
 * | generation | read the directory | write the effort |
 * | --- | --- | --- |
 * | 0.3.x | `ctx.modelDirectories.directoryFor(id)` (`store` + `load()`) | the same directory's `select()` |
 * | 0.3.x (no service) | `ctx.remote.models.catalog()` | `ctx.remote.session.selectModel()` |
 * | 0.1.5 – 0.2.x | `ctx.remote.session.modelCatalog()` | `ctx.remote.session.selectModel()` |
 * | <= 0.1.4 | `ctx.connection.api.sessions.models()` | `…selectModel()` |
 *
 * Whichever generation answers is remembered as {@link EffortApi.mode}, so the
 * slider keeps working on an old client after an upgrade and on a new client
 * without touching anything: the same bundle switches by itself.
 *
 * Two Cordis rules drive the shape of this file:
 *
 * - A service listed in the plugin's `inject` is a HARD dependency: a missing
 *   one parks the whole plugin forever. So only services present across every
 *   supported generation are hard dependencies; everything newer is picked up
 *   through `ctx.inject([...], child => …)`, which simply never activates on a
 *   host that lacks it.
 * - A remote namespace is itself a service key. Reading `ctx.remote.models`
 *   without `remote.models` in the injection list throws
 *   `cannot get property "remote.models" without inject`, which is why the new
 *   namespaces are only ever touched inside such a child injection.
 */
import { useEffect, useState } from 'react'

/** One model selection, as the directory and the write API speak it. */
export interface EffortSelection {
  provider: string
  model: string
  reasoningEffort?: string
}

/** One reasoning level offered by the selected model. */
export interface EffortLevel {
  id: string
  name: string
  description?: string
}

/** The advisory directory value every host generation reduces to. */
export interface EffortDirectory {
  current: EffortSelection | null
  groups: Array<{
    id: string
    models: Array<{
      id: string
      reasoning?: { efforts?: EffortLevel[]; defaultEffort?: string }
    }>
  }>
}

/**
 * What a catalog read answers with. Every generation fills `groups`; the
 * session's own choice arrives as `current` (0.3.x directory) or must be read
 * from the `modelSelection` projection, with `default` as the last resort.
 */
export interface EffortCatalogPayload {
  groups?: EffortDirectory['groups']
  current?: EffortSelection | null
  default?: EffortSelection
}

/** The `{ ok, value }` carrier, tolerating the older `result`-nested answer. */
interface ResultCarrier<T> {
  ok?: boolean
  value?: T
  error?: { code?: string; message?: string }
  result?: { ok?: boolean; value?: T; error?: { code?: string; message?: string } }
}

/** Which host generation answered. Reported on every mount for diagnosis. */
export type HostMode = 'model-directories' | 'remote-models' | 'remote-session' | 'connection-api'

/** The two verbs every effort surface needs, normalized across generations. */
export interface EffortApi {
  /** The generation that produced these verbs. */
  readonly mode: HostMode
  /** Read the generation's model directory. */
  models(request: { sessionId: string }): Promise<ResultCarrier<EffortCatalogPayload>>
  /** Install one reasoning level for the session. */
  selectModel(request: EffortSelection & { sessionId: string }): Promise<ResultCarrier<unknown>>
}

/**
 * Minimal structural view of the plugin context: enough to read services and to
 * open optional child injections without pinning one SDK generation's types.
 */
export interface EffortContext {
  get(name: string): unknown
  inject(deps: readonly string[], callback: (child: unknown) => void | (() => void)): void
}

/** One normalized carrier answer. */
export interface CarrierValue<T> {
  ok: boolean
  value: T | undefined
  error: { code?: string; message?: string } | undefined
}

/**
 * Unwrap any generation's answer into one shape.
 * @param response - the raw carrier.
 * @returns the normalized outcome.
 */
export function carrierOf<T>(response: ResultCarrier<T> | undefined): CarrierValue<T> {
  const source = response?.result ?? response
  return {
    ok: source?.ok === true,
    value: source?.value,
    error: source?.error,
  }
}

/** The 0.3.x per-session model directory (`ctx.modelDirectories`). */
interface ModernDirectory {
  store: { getSnapshot(): { groups?: readonly EffortDirectory['groups'][number][]; current?: EffortSelection | null; status?: string } }
  load?: () => Promise<unknown>
  select?: (selection: EffortSelection) => Promise<ResultCarrier<void>>
}

/** The 0.3.x per-session resolver service. */
interface ModernDirectoryResolver {
  directoryFor(sessionId: string): ModernDirectory
}

/** The `remote.models` namespace (0.3.x) — catalog only. */
interface RemoteModelsNamespace {
  catalog?: () => Promise<ResultCarrier<EffortCatalogPayload>>
}

/** The `remote.session` namespace (0.1.5+) — catalog (old) and the effort write (all). */
interface RemoteSessionNamespace {
  modelCatalog?: () => Promise<ResultCarrier<EffortCatalogPayload>>
  selectModel?: (request: EffortSelection & { sessionId: string }) => Promise<ResultCarrier<unknown>>
}

/** The retired `connection.api.sessions` face (<= 0.1.4). */
interface LegacySessionsApi {
  models?: (request: { sessionId: string }) => Promise<ResultCarrier<EffortDirectory>>
  selectModel?: (request: EffortSelection & { sessionId: string }) => Promise<ResultCarrier<unknown>>
}

/** A live view of what this client offers, refreshed as services come and go. */
export interface EffortHost {
  /** The generation the next {@link EffortHost.resolve} would use, if any. */
  mode(): HostMode | undefined
  /** Resolve the verbs for one session, or undefined when nothing is usable. */
  resolve(sessionId: string): EffortApi | undefined
}

/**
 * Start watching the client for the newest generation it supports.
 *
 * Each optional capability is opened as a child injection, so a host that lacks
 * it is unaffected: the child never activates and the slider falls back a
 * generation. Nothing here blocks plugin activation.
 * @param ctx - the plugin context.
 * @returns the live host probe.
 */
export function createEffortHost(ctx: EffortContext): EffortHost {
  let directories: ModernDirectoryResolver | undefined
  let remoteModels: RemoteModelsNamespace | undefined
  let remoteSession: RemoteSessionNamespace | undefined
  let legacySessions: LegacySessionsApi | undefined

  const open = (deps: readonly string[], bind: (child: unknown) => void, clear: () => void): void => {
    try {
      ctx.inject(deps, (child) => {
        bind(child)
        return () => { clear() }
      })
    } catch (error) {
      console.warn(`[effort-slider] optional inject ${deps.join('+')} failed:`, error)
    }
  }

  // 0.1.5+ always provides remote.session; declare it on the root inject too, so
  // this child is only about the newer siblings it needs alongside.
  open(['remote', 'remote.session'], (child) => {
    remoteSession = (child as { remote?: { session?: RemoteSessionNamespace } }).remote?.session
  }, () => { remoteSession = undefined })

  // 0.3.x: the catalog namespace split off from remote.session.
  open(['remote', 'remote.models'], (child) => {
    remoteModels = (child as { remote?: { models?: RemoteModelsNamespace } }).remote?.models
  }, () => { remoteModels = undefined })

  // 0.3.x: the official per-session directory resolver (richest path).
  open(['modelDirectories'], (child) => {
    directories = (child as { modelDirectories?: ModernDirectoryResolver }).modelDirectories
  }, () => { directories = undefined })

  // <= 0.1.4: the retired wire face. Kept last so it can never win over a
  // current one.
  open(['connection'], (child) => {
    legacySessions = (child as { connection?: { api?: { sessions?: LegacySessionsApi } } }).connection?.api?.sessions
  }, () => { legacySessions = undefined })

  const resolve = (sessionId: string): EffortApi | undefined => {
    // 0.3.x: one official directory answers both verbs and already knows the
    // session's own choice, so no projection read is needed.
    if (directories !== undefined && typeof directories.directoryFor === 'function') {
      let directory: ModernDirectory | undefined
      try {
        directory = directories.directoryFor(sessionId)
      } catch (error) {
        console.warn('[effort-slider] directoryFor failed:', error)
      }
      if (directory !== undefined) {
        return {
          mode: 'model-directories',
          models: async () => {
            let state = directory!.store.getSnapshot()
            // The official directory loads lazily (the picker calls load()); a
            // fresh session would otherwise report an empty group list.
            if ((state.status === 'idle' || state.groups === undefined || state.groups.length === 0)
              && typeof directory!.load === 'function') {
              try {
                await directory!.load()
              } catch (error) {
                console.warn('[effort-slider] directory load failed:', error)
              }
              state = directory!.store.getSnapshot()
            }
            return {
              ok: true,
              value: { groups: (state.groups ?? []) as EffortDirectory['groups'], current: state.current ?? null },
            }
          },
          selectModel: (request) => typeof directory!.select === 'function'
            ? directory!.select({ provider: request.provider, model: request.model, reasoningEffort: request.reasoningEffort })
            : Promise.resolve({ ok: false, error: { code: 'unsupported', message: 'directory has no select()' } }),
        }
      }
    }

    // 0.3.x without the resolver service: new catalog namespace, same write.
    if (remoteModels !== undefined && typeof remoteModels.catalog === 'function'
      && remoteSession !== undefined && typeof remoteSession.selectModel === 'function') {
      const session = remoteSession
      return {
        mode: 'remote-models',
        models: () => remoteModels!.catalog!(),
        selectModel: (request) => session.selectModel!(request),
      }
    }

    // 0.1.5 – 0.2.x: catalog and write both on remote.session.
    if (remoteSession !== undefined
      && typeof remoteSession.modelCatalog === 'function'
      && typeof remoteSession.selectModel === 'function') {
      const session = remoteSession
      return {
        mode: 'remote-session',
        models: () => session.modelCatalog!(),
        selectModel: (request) => session.selectModel!(request),
      }
    }

    // <= 0.1.4.
    if (legacySessions !== undefined
      && typeof legacySessions.models === 'function'
      && typeof legacySessions.selectModel === 'function') {
      const api = legacySessions
      return {
        mode: 'connection-api',
        models: (request) => api.models!(request),
        selectModel: (request) => api.selectModel!(request),
      }
    }

    return undefined
  }

  // Mirrors resolve(): a service that exists but cannot answer is not a mode.
  const mode = (): HostMode | undefined => {
    if (directories !== undefined && typeof directories.directoryFor === 'function') return 'model-directories'
    if (remoteModels !== undefined && typeof remoteModels.catalog === 'function'
      && remoteSession !== undefined && typeof remoteSession.selectModel === 'function') return 'remote-models'
    if (remoteSession !== undefined
      && typeof remoteSession.modelCatalog === 'function'
      && typeof remoteSession.selectModel === 'function') return 'remote-session'
    if (legacySessions !== undefined
      && typeof legacySessions.models === 'function'
      && typeof legacySessions.selectModel === 'function') return 'connection-api'
    return undefined
  }

  return { mode, resolve }
}

/**
 * The session's own model choice: the durable `modelSelection` projection's
 * `next` (then `lastUsed`), falling back to the directory default — the same
 * precedence the official picker uses.
 *
 * Only the pre-0.3 generations need this: their catalog is session-independent.
 * @param ctx - the plugin context.
 * @param sessionId - the owning session.
 * @param value - the freshly loaded directory value.
 * @returns the effective selection, or null when nothing is known.
 */
export function currentSelectionOf(
  ctx: EffortContext,
  sessionId: string,
  value: EffortCatalogPayload,
): EffortSelection | null {
  try {
    const sessions = ctx.get('sessions') as
      | { binding?: (id: string) => { session?: { projections?: { faceOf?: (key: string) => { getSnapshot?: () => unknown } } } } | undefined }
      | undefined
    const face = sessions?.binding?.(sessionId)?.session?.projections?.faceOf?.('modelSelection')
    const projected = face?.getSnapshot?.() as { next?: EffortSelection | null; lastUsed?: EffortSelection | null } | undefined
    const picked = projected?.next ?? projected?.lastUsed
    if (picked !== undefined && picked !== null) return picked
  } catch (error) {
    console.warn('[effort-slider] projection read failed:', error)
  }
  return value.current ?? value.default ?? null
}

/**
 * Load the per-session model directory once per surface mount.
 * @param api - the resolved verbs, or undefined when the host offers none.
 * @param ctx - the plugin context.
 * @param sessionId - the owning session.
 * @returns the directory, or null while it is unavailable.
 */
export function useEffortDirectory(
  api: EffortApi | undefined,
  ctx: EffortContext,
  sessionId: string,
): EffortDirectory | null {
  const [directory, setDirectory] = useState<EffortDirectory | null>(null)
  useEffect(() => {
    let alive = true
    setDirectory(null)
    if (api === undefined) {
      return () => {
        alive = false
      }
    }
    void api
      .models({ sessionId })
      .then((response) => {
        const { ok, value, error } = carrierOf(response)
        console.log('[effort-slider] models:', api.mode, ok
          ? `ok groups=${value?.groups?.length} current=${JSON.stringify(value?.current ?? (value as { default?: unknown } | undefined)?.default)}`
          : `fail ${error?.code}: ${error?.message}`)
        if (alive && ok && value !== undefined) {
          setDirectory({
            groups: value.groups ?? [],
            // The 0.3 directory already resolved the session's choice; older
            // generations need the projection read.
            current: value.current ?? currentSelectionOf(ctx, sessionId, value),
          })
        }
      })
      .catch((error: unknown) => {
        console.warn('[effort-slider] models threw:', error)
      })
    return () => {
      alive = false
    }
  }, [api, ctx, sessionId])
  return directory
}
