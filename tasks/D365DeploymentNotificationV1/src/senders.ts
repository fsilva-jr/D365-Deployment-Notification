import nodemailer from 'nodemailer';
import { Message } from './types';

type Fetcher = typeof fetch;

export function splitAddresses(value: string | undefined): string[] {
  return (value ?? '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
}

export const GRAPH_SCOPE = 'https://graph.microsoft.com/.default';
/** Audience of the Power Automate service (public cloud). Note the double slash: the resource itself ends with '/'. */
export const FLOW_SCOPE = 'https://service.flow.microsoft.com//.default';

export interface AppCredentials { tenantId: string; clientId: string; clientSecret: string; }

/** Client-credentials token for an Entra ID app registration. */
export async function getAppToken(c: AppCredentials, scope: string, fetcher: Fetcher = fetch): Promise<string> {
  const res = await fetcher(`https://login.microsoftonline.com/${encodeURIComponent(c.tenantId)}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, scope, grant_type: 'client_credentials' }).toString()
  });
  if (!res.ok) throw new Error(`Entra ID token request for '${scope}' failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

export interface GraphOptions { tenantId: string; clientId: string; clientSecret: string; from: string; to: string[]; cc: string[]; }

export async function sendViaGraph(msg: Message, o: GraphOptions, fetcher: Fetcher = fetch): Promise<void> {
  if (o.to.length === 0) throw new Error("'To' is required for email notifications.");

  const token = await getAppToken(o, GRAPH_SCOPE, fetcher);

  const recipients = (list: string[]) => list.map(address => ({ emailAddress: { address } }));
  const sendRes = await fetcher(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(o.from)}/sendMail`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        subject: msg.subject,
        body: { contentType: 'HTML', content: msg.html },
        toRecipients: recipients(o.to),
        ccRecipients: recipients(o.cc),
        importance: msg.model.mode === 'failed' ? 'high' : 'normal'
      },
      saveToSentItems: false
    })
  });
  if (!sendRes.ok) throw new Error(`Microsoft Graph sendMail failed: ${sendRes.status} ${await sendRes.text()}`);
}

export interface SmtpOptions { host: string; port: number; secure: boolean; user?: string; password?: string; from: string; to: string[]; cc: string[]; }

export async function sendViaSmtp(msg: Message, o: SmtpOptions): Promise<void> {
  if (o.to.length === 0) throw new Error("'To' is required for email notifications.");
  const transport = nodemailer.createTransport({
    host: o.host,
    port: o.port,
    secure: o.secure,
    auth: o.user ? { user: o.user, pass: o.password ?? '' } : undefined
  });
  await transport.sendMail({
    from: o.from,
    to: o.to,
    cc: o.cc.length ? o.cc : undefined,
    subject: msg.subject,
    html: msg.html,
    priority: msg.model.mode === 'failed' ? 'high' : 'normal'
  });
}

/** Adaptive Card summary for a Teams Workflows ("Post to a channel when a webhook request is received") webhook. */
export function buildTeamsCard(msg: Message): unknown {
  const m = msg.model;
  const facts = [
    { title: 'Environment', value: m.environmentUrl ? `[${m.environmentName}](${m.environmentUrl})` : m.environmentName },
    { title: 'Build', value: m.buildNumber },
    { title: 'Started', value: m.startTime },
    ...(m.isStarted ? [{ title: 'Expected end', value: m.expectedEndTime }] : [{ title: m.isFailed ? 'Failed' : 'Completed', value: m.endTime }, { title: 'Duration', value: m.duration }]),
    ...(m.requestedFor ? [{ title: 'Triggered by', value: m.requestedFor }] : [])
  ];
  const body: any[] = [
    { type: 'TextBlock', size: 'Large', weight: 'Bolder', text: m.title, wrap: true, color: m.isFailed ? 'Attention' : m.isCompleted ? 'Good' : 'Default' },
    { type: 'TextBlock', text: msg.subject, wrap: true, isSubtle: true },
    { type: 'FactSet', facts }
  ];
  if (!m.isFailed && m.includeWorkItems && m.workItems.length) {
    body.push({ type: 'TextBlock', weight: 'Bolder', text: `Work items (${m.workItems.length}${m.workItemsTruncated ? '+' : ''})`, spacing: 'Medium' });
    body.push({ type: 'TextBlock', wrap: true, text: m.workItems.slice(0, 30).map(w => `- [${w.type} ${w.id}](${w.url}) ${w.title} (${w.state})`).join('\n') });
  }
  const actions = m.releaseUrl ? [{ type: 'Action.OpenUrl', title: 'Open release', url: m.releaseUrl }] : [];
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      content: { $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', body, actions }
    }]
  };
}

/**
 * Posts to a Teams webhook (Power Automate "When a Teams webhook request is received").
 * With credentials, the request carries an Entra ID token for the Power Automate service, as required by
 * the trigger's "Any user in my tenant" / "Specific users in my tenant" options.
 */
/** True when the webhook URL carries a SAS signature (trigger set to "Anyone"): such a URL must not get a Bearer token too. */
export function hasSasSignature(webhookUrl: string): boolean {
  try {
    return new URL(webhookUrl).searchParams.has('sig');
  } catch {
    return /[?&]sig=/i.test(webhookUrl);
  }
}

export async function sendViaTeams(msg: Message, webhookUrl: string, credentials?: AppCredentials, fetcher: Fetcher = fetch): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // A signed (SAS) URL is already authenticated. Power Automate rejects a second scheme with 401
  // DirectApiRequestHasMoreThanOneAuthorization, so the Entra ID token is only added to unsigned URLs.
  if (credentials && !hasSasSignature(webhookUrl)) headers.Authorization = `Bearer ${await getAppToken(credentials, FLOW_SCOPE, fetcher)}`;
  const res = await fetcher(webhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildTeamsCard(msg))
  });
  if (!res.ok) throw new Error(`Teams webhook failed: ${res.status} ${await res.text()}`);
}
