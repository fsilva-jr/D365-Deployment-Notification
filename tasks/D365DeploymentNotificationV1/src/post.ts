import * as tl from 'azure-pipelines-task-lib/task';
import { SINGLE_TASK_MODE, rawMode, resolveMode, sendNotification } from './notify';

/**
 * Post-job step: in single-task mode, sends "completed" or "failed" from the final job status.
 * In the other modes it does nothing (the pipeline has its own Finished task).
 */
async function post(): Promise<boolean> {
  if (rawMode() !== SINGLE_TASK_MODE) {
    console.log('Post-job: nothing to do for this notification mode.');
    return false;
  }
  const status = tl.getVariable('Agent.JobStatus');
  console.log(`Post-job: job status is '${status ?? 'unknown'}'.`);
  await sendNotification(resolveMode('finished', status));
  return true;
}

if (require.main === module) {
  post()
    .then(sent => tl.setResult(tl.TaskResult.Succeeded, sent ? 'Notification sent.' : 'Nothing to send.'))
    // Never change the job result from the post-job phase: warn only.
    .catch(err => {
      tl.warning(`Notification not sent: ${(err as Error).message}`);
      tl.setResult(tl.TaskResult.Succeeded, 'Notification not sent (see warning).');
    });
}
