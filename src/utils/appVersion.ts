export const APP_VERSION = __APP_VERSION__;
export const APP_COMMIT = __APP_COMMIT__;
export const APP_BUILT_AT = new Date(__APP_BUILT_AT__);

const builtOn = APP_BUILT_AT.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** e.g. "v1.1.0 · f931691 · 15 Dec 2026": version, commit and build date, for telling deployments apart. */
export const APP_VERSION_LABEL = `v${APP_VERSION} · ${APP_COMMIT} · ${builtOn}`;
