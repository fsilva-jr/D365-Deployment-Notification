import * as tl from 'azure-pipelines-task-lib/task';
import { DevOpsClient } from './devops';
import { render, titleFor } from './render';
import { sendViaGraph, sendViaSmtp, sendViaTeams, splitAddresses } from './senders';
import { formatDuration, formatInTimeZone, isValidTimeZone, parseIsoDate } from './time';
import { Message, Mode, NotificationModel } from './types';

const START_VARIABLE = 'D365Notify.StartUtc';

/** Default mode: one task sends "started" when it runs and "completed"/"failed" in the post-job phase. */
export const SINGLE_TASK_MODE = 'startedandfinished';

/** True for an input whose variable did not resolve, e.g. the literal text '$(NotifyTo)'. */
export function isUnresolvedMacro(value: string | undefined): boolean {
  return /^\$\([^)]+\)$/.test((value ?? '').trim());
}

/** Input value, or '' when empty or when it is an unresolved '$(Variable)'. */
export function optionalInput(name: string): string {
  const value = (tl.getInput(name) ?? '').trim();
  return value && !isUnresolvedMacro(value) ? value : '';
}

/** Required input; the error names the conventional variable that would fill it. */
function requiredInput(name: string, label: string, conventionalVariable: string): string {
  const value = optionalInput(name);
  if (!value) throw new Error(`'${label}' is empty. Define the pipeline variable '${conventionalVariable}' (e.g. in a variable group) or fill the '${label}' input.`);
  return value;
}

export function rawMode(): string {
  return (optionalInput('mode') || SINGLE_TASK_MODE).toLowerCase();
}

/** 'finished' resolves to completed/failed from the job status. */
export function resolveMode(input: string, jobStatus: string | undefined): Mode {
  const mode = (input || 'started').toLowerCase();
  if (mode === 'started' || mode === 'completed' || mode === 'failed') return mode;
  if (mode === 'finished') {
    const status = (jobStatus ?? '').toLowerCase();
    return status === 'failed' || status === 'canceled' || status === 'cancelled' ? 'failed' : 'completed';
  }
  throw new Error(`Unknown notification mode '${input}'.`);
}

/** Explicit label wins; otherwise the build's source branch. Unresolved macros like '$(Branch)' are ignored. */
export function resolveBranch(label: string | undefined, sourceBranchName: string): string {
  const value = (label ?? '').trim();
  if (value && !/^\$\(.+\)$/.test(value)) return value;
  return sourceBranchName;
}

function toInt(value: string | undefined, fallback: number): number {
  const n = parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function variable(name: string): string {
  return tl.getVariable(name) ?? '';
}

export async function sendNotification(mode: Mode): Promise<void> {
  const channel = optionalInput('channel') || 'graph';
  let timeZone = optionalInput('timeZone') || 'UTC';
  if (!isValidTimeZone(timeZone)) {
    // A typo in the time zone must not stop the notification: fall back to UTC and say so.
    tl.warning(`Invalid time zone '${timeZone}'. Use an IANA name such as 'Australia/Sydney'. Using UTC.`);
    timeZone = 'UTC';
  }

  // --- Times ---------------------------------------------------------------------------------
  const now = new Date();
  let start: Date;
  if (mode === 'started') {
    start = now;
    tl.setVariable(START_VARIABLE, now.toISOString());
    tl.setVariable('StartUtc', now.toISOString(), false, true);
  } else {
    start = parseIsoDate(tl.getVariable(START_VARIABLE)) ?? now;
    if (!tl.getVariable(START_VARIABLE)) {
      tl.warning(`'${START_VARIABLE}' was not found. Add a 'Started' notification earlier in the same job to report the start time and duration.`);
    }
  }
  const expectedEnd = new Date(start.getTime() + toInt(optionalInput('expectedDurationMinutes'), 120) * 60000);

  // --- Work items and changes ----------------------------------------------------------------
  const includeWorkItems = tl.getBoolInput('includeWorkItems');
  const includeChanges = tl.getBoolInput('includeChanges');
  let notes = { workItems: [] as NotificationModel['workItems'], changes: [] as NotificationModel['changes'], workItemsTruncated: false, changesTruncated: false, isRedeploy: false };
  let releaseNotesError = '';
  if (mode !== 'failed' && (includeWorkItems || includeChanges)) {
    try {
      const token = tl.getEndpointAuthorizationParameter('SystemVssConnection', 'AccessToken', false);
      if (!token) throw new Error('System access token is not available.');
      const client = new DevOpsClient({
        collectionUri: variable('System.CollectionUri'),
        projectId: variable('System.TeamProjectId'),
        accessToken: token,
        buildId: Number(variable('Build.BuildId')) || undefined,
        releaseDefinitionId: Number(variable('Release.DefinitionId')) || undefined,
        releaseDefinitionEnvironmentId: Number(variable('Release.DefinitionEnvironmentId')) || undefined,
        primaryArtifactAlias: variable('Release.PrimaryArtifactSourceAlias') || undefined
      });
      const useBaseline = (optionalInput('baseline') || 'lastSuccessfulDeployment') === 'lastSuccessfulDeployment';
      const result = await client.getReleaseNotes(useBaseline, toInt(optionalInput('maxItems'), 200), includeWorkItems, includeChanges);
      notes = { workItems: result.workItems, changes: result.changes, workItemsTruncated: result.workItemsTruncated, changesTruncated: result.changesTruncated, isRedeploy: result.isRedeploy };
      console.log(`Work items: ${notes.workItems.length}, changes: ${notes.changes.length}`);
    } catch (err) {
      releaseNotesError = (err as Error).message;
      tl.warning(`Could not resolve work items/changes: ${releaseNotesError}`);
    }
  }

  // --- Model and rendering -------------------------------------------------------------------
  const { title, color } = titleFor(mode);
  const model: NotificationModel = {
    mode,
    isStarted: mode === 'started',
    isCompleted: mode === 'completed',
    isFailed: mode === 'failed',
    title,
    accentColor: color,
    environmentName: optionalInput('environmentName') || variable('Release.EnvironmentName') || variable('System.StageDisplayName') || 'Environment',
    environmentUrl: optionalInput('environmentUrl'),
    logoUrl: optionalInput('logoUrl'),
    buildNumber: variable('Build.BuildNumber'),
    branch: resolveBranch(optionalInput('branchLabel'), variable('Build.SourceBranchName')),
    releaseName: variable('Release.ReleaseName') || variable('Build.DefinitionName'),
    releaseUrl: variable('Release.ReleaseWebURL') || buildResultsUrl(),
    requestedFor: variable('Release.RequestedFor') || variable('Build.RequestedFor'),
    reason: variable('Release.Reason') || variable('Build.Reason'),
    startTime: formatInTimeZone(start, timeZone),
    expectedEndTime: formatInTimeZone(expectedEnd, timeZone),
    endTime: formatInTimeZone(now, timeZone),
    duration: formatDuration(start, now),
    includeWorkItems,
    includeChanges,
    ...notes,
    releaseNotesError
  };

  const message = render(model, optionalInput('subject'), templateFileInput());
  console.log(`Subject: ${message.subject}`);

  // --- Send ----------------------------------------------------------------------------------
  const targets = resolveChannels(channel);
  const failures: string[] = [];
  const sent: string[] = [];
  for (const target of targets) {
    try {
      await sendTo(target, message);
      sent.push(target);
      console.log(`Notification '${mode}' sent via ${target}.`);
    } catch (err) {
      // Try every channel even if one fails, then report all failures together.
      failures.push(`${target}: ${(err as Error).message}`);
    }
  }
  if (failures.length) {
    const prefix = sent.length ? `sent via ${sent.join(', ')}, but failed for ` : '';
    throw new Error(prefix + failures.join(' | '));
  }
}

/** 'graphTeams' -> ['graph', 'teams']. Single channels are returned as-is. */
export function resolveChannels(channel: string): string[] {
  const map: Record<string, string[]> = {
    graph: ['graph'], smtp: ['smtp'], teams: ['teams'],
    graphteams: ['graph', 'teams'], smtpteams: ['smtp', 'teams']
  };
  const result = map[channel.toLowerCase()];
  if (!result) throw new Error(`Unknown channel '${channel}'.`);
  return result;
}

async function sendTo(target: string, message: Message): Promise<void> {
  if (target === 'graph' || target === 'smtp') {
    const to = splitAddresses(optionalInput('to'));
    const cc = splitAddresses(optionalInput('cc'));
    if (to.length === 0) {
      throw new Error("'To' is empty. Define the pipeline variable 'NotifyTo' (e.g. in a variable group) or fill the 'To' input.");
    }
    if (target === 'graph') {
      await sendViaGraph(message, { ...entraCredentials(), from: requiredInput('graphFrom', 'Send as (mailbox)', 'NotifyFrom'), to, cc });
    } else {
      const password = optionalInput('smtpPassword') || undefined;
      if (password) tl.setSecret(password);
      await sendViaSmtp(message, {
        host: requiredInput('smtpHost', 'Server', 'SmtpHost'),
        port: toInt(optionalInput('smtpPort'), 587),
        secure: tl.getBoolInput('smtpSecure'),
        user: optionalInput('smtpUser') || undefined,
        password,
        from: requiredInput('smtpFrom', 'From', 'NotifyFrom'),
        to, cc
      });
    }
    return;
  }
  const url = requiredInput('teamsWebhookUrl', 'Webhook URL', 'TeamsWebhookUrl');
  tl.setSecret(url);
  const credentials = (optionalInput('teamsAuth') || 'entraId') === 'entraId' ? entraCredentials() : undefined;
  await sendViaTeams(message, url, credentials);
}

function entraCredentials(): { tenantId: string; clientId: string; clientSecret: string } {
  const secret = requiredInput('graphClientSecret', 'Client secret', 'GraphSecretId');
  tl.setSecret(secret);
  return {
    tenantId: requiredInput('graphTenantId', 'Tenant ID', 'GraphTenantId'),
    clientId: requiredInput('graphClientId', 'Client ID', 'GraphClientId'),
    clientSecret: secret
  };
}

/** An empty filePath input resolves to the working directory; treat anything that is not a file as unset. */
function templateFileInput(): string | undefined {
  const value = tl.getPathInput('templateFile', false, false);
  if (!value || isUnresolvedMacro(value)) return undefined;
  if (tl.exist(value) && tl.stats(value).isFile()) return value;
  if (tl.exist(value)) return undefined;
  throw new Error(`Template file '${value}' was not found.`);
}

function buildResultsUrl(): string {
  const c = variable('System.CollectionUri');
  const p = variable('System.TeamProject');
  const id = variable('Build.BuildId');
  return c && p && id ? `${c.replace(/\/?$/, '/')}${encodeURIComponent(p)}/_build/results?buildId=${id}` : '';
}
