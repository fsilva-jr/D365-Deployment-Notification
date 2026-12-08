import * as fs from 'fs';
import * as path from 'path';
import Handlebars from 'handlebars';
import { Message, Mode, NotificationModel } from './types';

const TITLES: Record<Mode, { title: string; color: string; verb: string }> = {
  started:   { title: 'Environment Downtime Notification',         color: '#000000', verb: 'started' },
  completed: { title: 'Environment Available - Deployment Completed', color: '#2E7D32', verb: 'completed' },
  failed:    { title: 'Deployment Failed - Action Required',        color: '#C62828', verb: 'failed' }
};

export function titleFor(mode: Mode): { title: string; color: string } {
  return { title: TITLES[mode].title, color: TITLES[mode].color };
}

export function defaultSubject(mode: Mode, environmentName: string, buildNumber: string): string {
  const prefix = mode === 'failed' ? 'ACTION REQUIRED: ' : '';
  const build = buildNumber ? ` - ${buildNumber}` : '';
  return `${prefix}[${environmentName}] Deployment ${TITLES[mode].verb}${build}`;
}

export function defaultTemplatePath(): string {
  return path.join(__dirname, '..', 'templates', 'default.hbs');
}

export function render(model: NotificationModel, subjectTemplate: string | undefined, templateFile?: string): Message {
  const source = fs.readFileSync(templateFile && templateFile.trim() ? templateFile : defaultTemplatePath(), 'utf8');
  const html = Handlebars.compile(source)(model);
  const subject = subjectTemplate && subjectTemplate.trim()
    ? Handlebars.compile(subjectTemplate, { noEscape: true })(model)
    : defaultSubject(model.mode, model.environmentName, model.buildNumber);
  return { subject, html, model };
}
