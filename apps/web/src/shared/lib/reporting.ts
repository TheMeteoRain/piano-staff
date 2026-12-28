/** Whether this build reports errors, speed and use (app/telemetry.ts); the
 * learner can turn that off in Settings › App. */
export const reporting =
  import.meta.env.PROD && import.meta.env.VITE_FARO_ACTIVE === 'true'
