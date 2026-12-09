// Renders the default template and the Teams card with fictional data (Contoso) for Marketplace screenshots.
const fs = require('fs');
const path = require('path');
const T = path.join(__dirname, '..', '..', 'tasks', 'D365DeploymentNotificationV1', 'dist') + '/';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const { render, titleFor } = require(T + 'render.js');
const { buildTeamsCard } = require(T + 'senders.js');
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'contoso-logo.png')).toString('base64');
const wis = [
  { id: 4812, type: 'User Story', title: 'Customer credit limit check on sales order release', state: 'Done', url: 'https://dev.azure.com/contoso/_workitems/edit/4812' },
  { id: 4830, type: 'Bug', title: 'Packing slip report shows wrong delivery address', state: 'Resolved', url: 'https://dev.azure.com/contoso/_workitems/edit/4830' },
  { id: 4841, type: 'Task', title: 'Batch job for nightly inventory reconciliation', state: 'Done', url: 'https://dev.azure.com/contoso/_workitems/edit/4841' }];
const chs = [
  { id: '2210', displayId: 'C2210', message: 'Credit limit validation on release to warehouse', author: 'Alex Wilber' },
  { id: '2214', displayId: 'C2214', message: 'Fix delivery address on packing slip', author: 'Megan Bowen' },
  { id: '2219', displayId: 'C2219', message: 'Inventory reconciliation batch class', author: 'Alex Wilber' }];
function model(mode) {
  const t = titleFor(mode);
  return { mode, isStarted: mode === 'started', isCompleted: mode === 'completed', isFailed: mode === 'failed',
    title: t.title, accentColor: t.color, environmentName: 'CONTOSO-PROD', environmentUrl: 'https://contoso-prod.operations.dynamics.com/',
    logoUrl: logo, buildNumber: '26.12.09.1', branch: 'main', releaseName: 'Deploy to CONTOSO-PROD-12', releaseUrl: 'https://dev.azure.com/contoso',
    requestedFor: 'Alex Wilber', reason: 'Manual', startTime: 'Wed 09 Dec 2026 10:00 PM AEDT', expectedEndTime: 'Thu 10 Dec 2026 12:00 AM AEDT',
    endTime: mode === 'failed' ? 'Wed 09 Dec 2026 10:18 PM AEDT' : 'Wed 09 Dec 2026 10:47 PM AEDT', duration: mode === 'failed' ? '0h 18m' : '0h 47m',
    includeWorkItems: true, includeChanges: true, workItems: wis, changes: chs, workItemsTruncated: false, changesTruncated: false,
    releaseNotesError: '', isRedeploy: false };
}
for (const m of ['started', 'completed', 'failed']) {
  const msg = render(model(m));
  fs.writeFileSync(path.join(OUT, `email-${m}.html`), `<html><body style="margin:0;padding:24px;background:#f3f2f1;font-family:Segoe UI,Arial">
  <div style="display:inline-block;background:#fff;padding:16px;box-shadow:0 1px 4px #0002">
  <div style="font:600 15px Segoe UI,Arial;margin-bottom:12px;color:#222">${msg.subject}</div>${msg.html}</div></body></html>`);
}
const cards = ['started', 'completed'].map(m => { const msg = render(model(m)); return JSON.stringify(buildTeamsCard(msg)); });
fs.writeFileSync(path.join(OUT, 'teams.html'), `<html><head><script src="../node_modules/markdown-it/dist/markdown-it.min.js"></script><script src="../node_modules/adaptivecards/dist/adaptivecards.js"></script>
<style>body{margin:0;padding:24px;background:#1f1f1f;font-family:'Segoe UI',Arial}.c{width:620px;background:#292929;border-radius:6px;padding:4px 8px;margin-bottom:16px}
.ac-textBlock a{color:#9B8CFF}.ac-textBlock p,.ac-textBlock ul{margin:0}.ac-pushButton{background:#292929!important;color:#fff!important;border:1px solid #666!important;border-radius:4px;padding:6px 14px;font-weight:600}</style></head><body>
<div id="a" class="c"></div><div id="b" class="c"></div><script>
const md = window.markdownit(); AdaptiveCards.AdaptiveCard.onProcessMarkdown = (t, r) => { r.outputHtml = md.render(t); r.didProcess = true; };
const hc = new AdaptiveCards.HostConfig({ factSet: { title: { weight: "bolder", wrap: false, maxWidth: 170 }, value: { wrap: true }, spacing: 10 }, fontFamily: "Segoe UI, Arial", containerStyles: { default: { backgroundColor: "#292929",
 foregroundColors: { default: { default: "#FFFFFF", subtle: "#B0B0B0" }, accent: { default: "#9B8CFF", subtle: "#9B8CFF" }, good: { default: "#2EB82E", subtle: "#2EB82E" }, attention: { default: "#FF5C5C", subtle: "#FF5C5C" } } } } });
[${cards.join(',')}].forEach((j, i) => { const c = new AdaptiveCards.AdaptiveCard(); c.hostConfig = hc; c.parse(j.content ?? j.attachments?.[0]?.content ?? j); document.getElementById(i ? 'b' : 'a').appendChild(c.render()); });
</script></body></html>`);
console.log('HTML written to ' + OUT);
