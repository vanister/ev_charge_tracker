// Case dates are local to this zone, and the app formats dates in the process's zone. Importing
// this pins the process to it, so the context and the expected dates can never disagree
export const EVAL_TIME_ZONE = 'America/Los_Angeles';

process.env.TZ = EVAL_TIME_ZONE;
