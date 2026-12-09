export type Mode = 'started' | 'completed' | 'failed';

export interface WorkItemInfo {
  id: number;
  type: string;
  title: string;
  state: string;
  url: string;
}

export interface ChangeInfo {
  id: string;
  displayId: string;
  message: string;
  author: string;
  url?: string;
}

export interface NotificationModel {
  mode: Mode;
  isStarted: boolean;
  isCompleted: boolean;
  isFailed: boolean;
  title: string;
  accentColor: string;
  environmentName: string;
  environmentUrl: string;
  logoUrl: string;
  buildNumber: string;
  branch: string;
  releaseName: string;
  releaseUrl: string;
  requestedFor: string;
  reason: string;
  startTime: string;
  expectedEndTime: string;
  endTime: string;
  duration: string;
  includeWorkItems: boolean;
  includeChanges: boolean;
  workItems: WorkItemInfo[];
  changes: ChangeInfo[];
  workItemsTruncated: boolean;
  changesTruncated: boolean;
  releaseNotesError: string;
  isRedeploy: boolean;
}

export interface Message {
  subject: string;
  html: string;
  model: NotificationModel;
}
