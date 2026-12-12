import * as assert from 'assert';
import { DevOpsClient, formatChangeId, toCollectionUri, toReleaseManagementUri } from '../devops';
import { isUnresolvedMacro, resolveBranch, resolveMode } from '../index';
import { resolveChannels } from '../notify';
import { defaultSubject, render, titleFor } from '../render';
import { FLOW_SCOPE, buildTeamsCard, sendViaTeams, splitAddresses } from '../senders';
import { formatDuration, formatInTimeZone, isValidTimeZone } from '../time';
import { NotificationModel } from '../types';

describe('time', () => {
  it('validates IANA time zones', () => {
    assert.strictEqual(isValidTimeZone('Australia/Sydney'), true);
    assert.strictEqual(isValidTimeZone('Australia/Sidney'), false);
  });
  it('uses daylight saving abbreviation in Sydney summer', () => {
    // 2026-12-08T22:09Z = Wed 09 Dec 2026 09:09 AEDT
    assert.strictEqual(formatInTimeZone(new Date('2026-12-08T22:09:00Z'), 'Australia/Sydney'), 'Wed 09 Dec 2026 09:09 AM AEDT');
  });
  it('uses standard abbreviation in Sydney winter', () => {
    assert.strictEqual(formatInTimeZone(new Date('2026-07-01T00:30:00Z'), 'Australia/Sydney'), 'Wed 01 Jul 2026 10:30 AM AEST');
  });
  it('formats durations', () => {
    assert.strictEqual(formatDuration(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T01:05:20Z')), '1h 05m');
    assert.strictEqual(formatDuration(new Date('2026-01-01T01:00:00Z'), new Date('2026-01-01T00:00:00Z')), '< 1m');
  });
});

describe('mode', () => {
  it('resolves finished from job status', () => {
    assert.strictEqual(resolveMode('finished', 'Succeeded'), 'completed');
    assert.strictEqual(resolveMode('finished', 'SucceededWithIssues'), 'completed');
    assert.strictEqual(resolveMode('finished', 'Failed'), 'failed');
    assert.strictEqual(resolveMode('finished', 'Canceled'), 'failed');
    assert.strictEqual(resolveMode('started', 'Failed'), 'started');
  });
  it('resolves the branch label', () => {
    assert.strictEqual(resolveBranch('DEV', 'Trunk'), 'DEV');
    assert.strictEqual(resolveBranch('', 'Trunk'), 'Trunk');
    assert.strictEqual(resolveBranch('$(Branch)', 'Trunk'), 'Trunk');
  });
  it('detects unresolved variable macros', () => {
    assert.strictEqual(isUnresolvedMacro('$(NotifyTo)'), true);
    assert.strictEqual(isUnresolvedMacro(' $(GraphTenantId) '), true);
    assert.strictEqual(isUnresolvedMacro('a@b.com'), false);
    assert.strictEqual(isUnresolvedMacro('x $(y)'), false);
    assert.strictEqual(isUnresolvedMacro(''), false);
  });
  it('resolves channel combinations', () => {
    assert.deepStrictEqual(resolveChannels('graph'), ['graph']);
    assert.deepStrictEqual(resolveChannels('graphTeams'), ['graph', 'teams']);
    assert.deepStrictEqual(resolveChannels('smtpTeams'), ['smtp', 'teams']);
    assert.throws(() => resolveChannels('fax'));
  });
  it('rejects unknown modes', () => assert.throws(() => resolveMode('bogus', undefined)));
});

describe('devops helpers', () => {
  it('maps release management host', () => {
    assert.strictEqual(toReleaseManagementUri('https://dev.azure.com/org/'), 'https://vsrm.dev.azure.com/org/');
    assert.strictEqual(toReleaseManagementUri('https://org.visualstudio.com/'), 'https://org.vsrm.visualstudio.com/');
  });
  it('normalises the release management collection uri', () => {
    assert.strictEqual(toCollectionUri('https://vsrm.dev.azure.com/org/'), 'https://dev.azure.com/org/');
    assert.strictEqual(toCollectionUri('https://org.vsrm.visualstudio.com/'), 'https://org.visualstudio.com/');
    assert.strictEqual(toReleaseManagementUri('https://vsrm.dev.azure.com/org/'), 'https://vsrm.dev.azure.com/org/');
  });
  it('formats change ids', () => {
    assert.strictEqual(formatChangeId('1707', 'TfsVersionControl'), 'C1707');
    assert.strictEqual(formatChangeId('C1709', 'TfsVersionControl'), 'C1709');
    assert.strictEqual(formatChangeId('a1b2c3d4e5f6', 'TfsGit'), 'a1b2c3d4');
  });

  it('queries changes between the baseline build and the current build', async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: any) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      const json = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body }) as any;
      if (url.includes('/_apis/release/deployments')) return json({ value: [
        { deploymentStatus: 'inProgress', release: { artifacts: [{ alias: '_Build', isPrimary: true, type: 'Build', definitionReference: { version: { id: '120' } } }] } },
        { deploymentStatus: 'failed', release: { artifacts: [{ alias: '_Build', isPrimary: true, type: 'Build', definitionReference: { version: { id: '110' } } }] } },
        { deploymentStatus: 'partiallySucceeded', release: { artifacts: [{ alias: '_Build', isPrimary: true, type: 'Build', definitionReference: { version: { id: '100' } } }] } }] });
      if (url.includes('/_apis/build/changes')) return json({ value: [{ id: '1707', type: 'TfsVersionControl', message: 'Fix\nsecond line', author: { displayName: 'Dev' } }] });
      if (url.includes('/_apis/build/workitems')) return json({ value: [{ id: '42' }] });
      if (url.includes('workitemsbatch')) return json({ value: [{ id: 42, fields: { 'System.WorkItemType': 'Bug', 'System.Title': 'T', 'System.State': 'Done' } }] });
      throw new Error('unexpected ' + url);
    }) as unknown as typeof fetch;

    const client = new DevOpsClient({ collectionUri: 'https://vsrm.dev.azure.com/org/', projectId: 'p1', accessToken: 'x', buildId: 120, releaseDefinitionId: 93, releaseDefinitionEnvironmentId: 1 }, fake);
    const notes = await client.getReleaseNotes(true, 200, true, true);

    assert.strictEqual(notes.baselineBuildId, 100);
    assert.ok(calls.some(c => c.startsWith('GET https://vsrm.dev.azure.com/org/p1/_apis/release/deployments')));
    assert.ok(calls.some(c => c.startsWith('GET https://dev.azure.com/org/p1/_apis/build/changes?fromBuildId=100&toBuildId=120')));
    assert.ok(calls.some(c => c.startsWith('GET https://dev.azure.com/org/p1/_apis/build/workitems?fromBuildId=100&toBuildId=120')));
    assert.ok(calls.some(c => c.startsWith('POST https://dev.azure.com/org/p1/_apis/wit/workitemsbatch')));
    assert.deepStrictEqual(notes.changes[0], { id: '1707', displayId: 'C1707', message: 'Fix', author: 'Dev', url: undefined });
    assert.strictEqual(notes.workItems[0].url, 'https://dev.azure.com/org/p1/_workitems/edit/42');
  });

  it('falls back to current-build notes when there is no earlier deployment', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      const json = (body: unknown) => ({ ok: true, status: 200, statusText: 'OK', json: async () => body }) as any;
      if (url.includes('/_apis/release/deployments')) return json({ value: [{ deploymentStatus: 'inProgress', release: { artifacts: [] } }] });
      return json({ value: [] });
    }) as unknown as typeof fetch;
    const client = new DevOpsClient({ collectionUri: 'https://dev.azure.com/org/', projectId: 'p1', accessToken: 'x', buildId: 120, releaseDefinitionId: 1, releaseDefinitionEnvironmentId: 1 }, fake);
    const notes = await client.getReleaseNotes(true, 200, true, true);
    assert.strictEqual(notes.baselineBuildId, undefined);
    assert.ok(calls.some(c => c.includes('/_apis/build/builds/120/changes')));
  });

  it('returns nothing on a redeploy of the same build', async () => {
    const fake = (async () => ({ ok: true, json: async () => ({ value: [{ deploymentStatus: 'succeeded', release: { artifacts: [{ isPrimary: true, definitionReference: { version: { id: '120' } } }] } }] }) })) as unknown as typeof fetch;
    const client = new DevOpsClient({ collectionUri: 'https://dev.azure.com/org/', projectId: 'p1', accessToken: 'x', buildId: 120, releaseDefinitionId: 1, releaseDefinitionEnvironmentId: 1 }, fake);
    const notes = await client.getReleaseNotes(true, 200, true, true);
    assert.strictEqual(notes.changes.length + notes.workItems.length, 0);
    assert.strictEqual(notes.isRedeploy, true);
  });
});

function model(mode: 'started' | 'completed' | 'failed'): NotificationModel {
  const t = titleFor(mode);
  return {
    mode, isStarted: mode === 'started', isCompleted: mode === 'completed', isFailed: mode === 'failed',
    title: t.title, accentColor: t.color, environmentName: 'PROD', environmentUrl: 'https://x.operations.dynamics.com/', logoUrl: '',
    buildNumber: '26.12.09.1', branch: 'PROD', releaseName: 'Deploy-1', releaseUrl: 'https://r', requestedFor: 'Dev', reason: 'Manual',
    startTime: 'S', expectedEndTime: 'E', endTime: 'F', duration: '0h 10m', includeWorkItems: true, includeChanges: true,
    workItems: [{ id: 1, type: 'Bug', title: '<script>x</script>', state: 'Done', url: 'https://w/1' }],
    changes: [], workItemsTruncated: false, changesTruncated: false, releaseNotesError: '', isRedeploy: false
  };
}

describe('render', () => {
  it('builds default subjects', () => {
    assert.strictEqual(defaultSubject('started', 'PROD', '1.0'), '[PROD] Deployment started - 1.0');
    assert.strictEqual(defaultSubject('failed', 'PROD', '1.0'), 'ACTION REQUIRED: [PROD] Deployment failed - 1.0');
  });
  it('renders the started template with the window and escapes content', () => {
    const msg = render(model('started'), undefined);
    assert.ok(msg.html.includes('Expected end by (latest): <strong>E</strong>'));
    assert.ok(msg.html.includes('&lt;script&gt;'));
    assert.ok(!msg.html.includes('<script>'));
  });
  it('explains a redeployment instead of listing nothing', () => {
    const m = model('completed'); m.workItems = []; m.isRedeploy = true;
    const html = render(m, undefined).html;
    assert.ok(html.includes('Redeployment: build 26.12.09.1'));
    assert.ok(!html.includes('No work items'));
  });
  it('links changes when a url is available', () => {
    const m = model('completed'); m.changes = [{ id: 'C1', displayId: 'C1', message: 'm', author: 'a', url: 'https://c/1' }];
    assert.ok(render(m, undefined).html.includes('<a href="https://c/1">C1</a>'));
  });
  it('shows only the error when release notes could not be retrieved', () => {
    const m = model('completed'); m.workItems = []; m.releaseNotesError = 'boom';
    const html = render(m, undefined).html;
    assert.ok(html.includes('could not be retrieved: boom'));
    assert.ok(!html.includes('No work items'));
  });
  it('renders completed with duration and failed without release notes', () => {
    assert.ok(render(model('completed'), undefined).html.includes('Duration: <strong>0h 10m</strong>'));
    const failed = render(model('failed'), undefined).html;
    assert.ok(failed.includes('Failed at'));
    assert.ok(!failed.includes('Work items ('));
  });
  it('supports custom subject templates', () => {
    assert.strictEqual(render(model('completed'), '{{environmentName}} done ({{duration}})').subject, 'PROD done (0h 10m)');
  });
});

describe('senders', () => {
  it('splits addresses', () => assert.deepStrictEqual(splitAddresses('a@x.com; b@x.com,, '), ['a@x.com', 'b@x.com']));
  it('sends an Entra ID token for the Power Automate service to the Teams webhook', async () => {
    const calls: { url: string; init: any }[] = [];
    const fake = (async (url: string, init: any) => {
      calls.push({ url, init });
      if (url.includes('/oauth2/v2.0/token')) return { ok: true, json: async () => ({ access_token: 'tok' }) } as any;
      return { ok: true, text: async () => '' } as any;
    }) as unknown as typeof fetch;
    await sendViaTeams(render(model('started'), undefined), 'https://flow/hook', { tenantId: 't', clientId: 'c', clientSecret: 's' }, fake);
    assert.ok(String(calls[0].init.body).includes(encodeURIComponent(FLOW_SCOPE)));
    assert.strictEqual(calls[1].init.headers.Authorization, 'Bearer tok');
  });
  it('calls an anonymous Teams webhook without a token', async () => {
    const calls: any[] = [];
    const fake = (async (url: string, init: any) => { calls.push(init); return { ok: true, text: async () => '' } as any; }) as unknown as typeof fetch;
    await sendViaTeams(render(model('started'), undefined), 'https://flow/hook', undefined, fake);
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].headers.Authorization, undefined);
  });
  it('does not add a token to a signed (SAS) Teams webhook URL', async () => {
    const calls: { url: string; init: any }[] = [];
    const fake = (async (url: string, init: any) => { calls.push({ url, init }); return { ok: true, text: async () => '' } as any; }) as unknown as typeof fetch;
    await sendViaTeams(render(model('started'), undefined), 'https://x.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/w/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=abc', { tenantId: 't', clientId: 'c', clientSecret: 's' }, fake);
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].init.headers.Authorization, undefined);
  });
  it('builds a Teams adaptive card', () => {
    const card: any = buildTeamsCard(render(model('completed'), undefined));
    assert.strictEqual(card.attachments[0].contentType, 'application/vnd.microsoft.card.adaptive');
    assert.ok(JSON.stringify(card).includes('Duration'));
  });
});
