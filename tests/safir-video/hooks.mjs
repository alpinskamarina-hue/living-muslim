// «ai» and «@vercel/blob» replaced by fakes (tests/safir-video/ai.mjs, blob.mjs)
const here = new URL('./', import.meta.url).href;
const map = { ai: here + 'ai.mjs', '@vercel/blob': here + 'blob.mjs' };
export async function resolve(spec, ctx, next) { return map[spec] ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }
