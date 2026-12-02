export const SESSION_MINUTES = 10; // idle lifetime, extended by activity
export const SESSION_MAX_MINUTES = 60; // hard cap from creation
export const FILE_TTL_HOURS = 24; // relayed files are deleted after this
export const MAX_DEVICES = 2;
export const MAX_FILE_BYTES = Number(process.env.MAX_FILE_MB ?? 10) * 1024 * 1024;
export const minutes = (n: number) => n * 60_000;
export const hours = (n: number) => n * 3_600_000;
