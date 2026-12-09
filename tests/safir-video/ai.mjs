export const calls = globalThis.__calls = { start: [], status: [] };
export async function experimental_startVideo(a) { calls.start.push(a); if (globalThis.__startThrow?.(a)) throw new Error(globalThis.__startThrow(a)); return { operation: { n: calls.start.length }, providerMetadata: { gateway: { asyncJob: { jobId: 'job' + calls.start.length } } } }; }
export async function experimental_getVideoStatus(m, o) { calls.status.push(o.operation); return globalThis.__status(o.operation); }
export async function generateImage() { return {}; }
