import * as tl from 'azure-pipelines-task-lib/task';
import { SINGLE_TASK_MODE, rawMode, resolveMode, sendNotification } from './notify';

export { resolveBranch, resolveMode, isUnresolvedMacro } from './notify';

/** Main step. In single-task mode it sends "started"; the post-job step sends the outcome. */
async function main(): Promise<void> {
  const mode = rawMode();
  const effective = mode === SINGLE_TASK_MODE ? 'started' : resolveMode(mode, tl.getVariable('Agent.JobStatus'));
  await sendNotification(effective);
}

if (require.main === module) {
  main()
    .then(() => tl.setResult(tl.TaskResult.Succeeded, 'Notification sent.'))
    // A notification must never break a deployment: report the problem without failing the job.
    .catch(err => tl.setResult(tl.TaskResult.SucceededWithIssues, `Notification not sent: ${(err as Error).message}`));
}
