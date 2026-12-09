import { ChangeInfo, WorkItemInfo } from './types';

export interface DevOpsContext {
  collectionUri: string;   // e.g. https://dev.azure.com/org/
  projectId: string;
  accessToken: string;
  buildId?: number;
  releaseDefinitionId?: number;
  releaseDefinitionEnvironmentId?: number;
  primaryArtifactAlias?: string;
}

const BASELINE_STATUSES = ['succeeded', 'partiallysucceeded'];

export interface ReleaseNotes {
  workItems: WorkItemInfo[];
  changes: ChangeInfo[];
  workItemsTruncated: boolean;
  changesTruncated: boolean;
  baselineBuildId?: number;
  isRedeploy: boolean;
}

type Fetcher = typeof fetch;

/**
 * In classic release jobs System.CollectionUri points to the Release Management host
 * (https://vsrm.dev.azure.com/org/). Build and work item APIs live on the main host.
 */
export function toCollectionUri(uri: string): string {
  const u = uri.endsWith('/') ? uri : uri + '/';
  if (u.startsWith('https://vsrm.dev.azure.com/')) return u.replace('https://vsrm.dev.azure.com/', 'https://dev.azure.com/');
  const m = u.match(/^https:\/\/([^./]+)\.vsrm\.visualstudio\.com\/(.*)$/);
  if (m) return `https://${m[1]}.visualstudio.com/${m[2]}`;
  return u;
}

/** Release Management lives on a separate host (vsrm). */
export function toReleaseManagementUri(collectionUri: string): string {
  const uri = toCollectionUri(collectionUri);
  if (uri.startsWith('https://dev.azure.com/')) {
    return uri.replace('https://dev.azure.com/', 'https://vsrm.dev.azure.com/');
  }
  const m = uri.match(/^https:\/\/([^./]+)\.visualstudio\.com\/(.*)$/);
  if (m) return `https://${m[1]}.vsrm.visualstudio.com/${m[2]}`;
  return uri; // Azure DevOps Server: same host
}

export function formatChangeId(id: string, type: string | undefined): string {
  if (type && /tfsversioncontrol/i.test(type)) return /^c/i.test(id) ? id.toUpperCase() : `C${id}`;
  return id.length > 8 ? id.substring(0, 8) : id;
}

export class DevOpsClient {
  private readonly base: string;
  private readonly rmBase: string;

  constructor(private readonly ctx: DevOpsContext, private readonly fetcher: Fetcher = fetch) {
    ctx.collectionUri = toCollectionUri(ctx.collectionUri);
    const c = ctx.collectionUri;
    this.base = `${c}${encodeURIComponent(ctx.projectId)}`;
    this.rmBase = `${toReleaseManagementUri(c)}${encodeURIComponent(ctx.projectId)}`;
  }

  private async get<T>(url: string): Promise<T> {
    const res = await this.fetcher(url, { headers: this.headers() });
    if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  }

  private async post<T>(url: string, body: unknown): Promise<T> {
    const res = await this.fetcher(url, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`POST ${url} failed: ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.ctx.accessToken}`, Accept: 'application/json' };
  }

  /** Build id of the primary artifact in the last successful deployment to this release stage. */
  async getBaselineBuildId(): Promise<number | undefined> {
    const { releaseDefinitionId, releaseDefinitionEnvironmentId } = this.ctx;
    if (!releaseDefinitionId || !releaseDefinitionEnvironmentId) return undefined;

    // Partially succeeded deployments also put code on the environment, so they count as a baseline.
    // The in-progress deployment of this release is neither status, so it is never its own baseline;
    // an earlier successful attempt of the same release is, which is how a redeploy is detected.
    const url = `${this.rmBase}/_apis/release/deployments?definitionId=${releaseDefinitionId}` +
      `&definitionEnvironmentId=${releaseDefinitionEnvironmentId}&deploymentStatus=all` +
      `&queryOrder=descending&$top=25&api-version=7.1`;
    const result = await this.get<{ value: any[] }>(url);
    const last = (result.value ?? []).find(d => BASELINE_STATUSES.includes(String(d?.deploymentStatus ?? '').toLowerCase()));
    const artifacts: any[] = last?.release?.artifacts ?? [];
    const primary = artifacts.find(a => this.ctx.primaryArtifactAlias && a.alias === this.ctx.primaryArtifactAlias)
      ?? artifacts.find(a => a.isPrimary)
      ?? artifacts.find(a => a.type === 'Build');
    const id = Number(primary?.definitionReference?.version?.id);
    return Number.isFinite(id) && id > 0 ? id : undefined;
  }

  async getReleaseNotes(useBaseline: boolean, maxItems: number, wantWorkItems: boolean, wantChanges: boolean): Promise<ReleaseNotes> {
    const toBuildId = this.ctx.buildId;
    if (!toBuildId) throw new Error('Build.BuildId is not available; cannot resolve work items and changes.');

    let baselineBuildId: number | undefined;
    if (useBaseline) baselineBuildId = await this.getBaselineBuildId();
    if (baselineBuildId === toBuildId) {
      return { workItems: [], changes: [], workItemsTruncated: false, changesTruncated: false, baselineBuildId, isRedeploy: true };
    }

    const top = maxItems + 1;
    const between = baselineBuildId ? `fromBuildId=${baselineBuildId}&toBuildId=${toBuildId}&` : '';
    const changesUrl = baselineBuildId
      ? `${this.base}/_apis/build/changes?${between}$top=${top}&api-version=7.1-preview.2`
      : `${this.base}/_apis/build/builds/${toBuildId}/changes?$top=${top}&api-version=7.1`;
    const wiUrl = baselineBuildId
      ? `${this.base}/_apis/build/workitems?${between}$top=${top}&api-version=7.1-preview.2`
      : `${this.base}/_apis/build/builds/${toBuildId}/workitems?$top=${top}&api-version=7.1`;

    let changes: ChangeInfo[] = [];
    let changesTruncated = false;
    if (wantChanges) {
      const raw = (await this.get<{ value: any[] }>(changesUrl)).value ?? [];
      changesTruncated = raw.length > maxItems;
      changes = raw.slice(0, maxItems).map(c => ({
        id: String(c.id),
        displayId: formatChangeId(String(c.id), c.type),
        message: String(c.message ?? '').split(/\r?\n/)[0],
        author: c.author?.displayName ?? c.author?.uniqueName ?? '',
        url: c.displayUri
      }));
    }

    let workItems: WorkItemInfo[] = [];
    let workItemsTruncated = false;
    if (wantWorkItems) {
      const refs = (await this.get<{ value: { id: string }[] }>(wiUrl)).value ?? [];
      workItemsTruncated = refs.length > maxItems;
      const ids = refs.slice(0, maxItems).map(r => Number(r.id)).filter(Number.isFinite);
      workItems = await this.getWorkItems(ids);
    }

    return { workItems, changes, workItemsTruncated, changesTruncated, baselineBuildId, isRedeploy: false };
  }

  private async getWorkItems(ids: number[]): Promise<WorkItemInfo[]> {
    const items: WorkItemInfo[] = [];
    const c = this.ctx.collectionUri.endsWith('/') ? this.ctx.collectionUri : this.ctx.collectionUri + '/';
    for (let i = 0; i < ids.length; i += 200) {
      const batch = ids.slice(i, i + 200);
      const res = await this.post<{ value: any[] }>(`${this.base}/_apis/wit/workitemsbatch?api-version=7.1`, {
        ids: batch,
        fields: ['System.Id', 'System.WorkItemType', 'System.Title', 'System.State'],
        errorPolicy: 'omit'
      });
      for (const wi of res.value ?? []) {
        if (!wi) continue;
        const f = wi.fields ?? {};
        items.push({
          id: wi.id,
          type: f['System.WorkItemType'] ?? '',
          title: f['System.Title'] ?? '',
          state: f['System.State'] ?? '',
          url: `${c}${encodeURIComponent(this.ctx.projectId)}/_workitems/edit/${wi.id}`
        });
      }
    }
    // Keep the order returned by the build API (most recent first).
    const order = new Map(ids.map((id, idx) => [id, idx]));
    return items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }
}
