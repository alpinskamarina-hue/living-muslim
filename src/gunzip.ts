export async function gunzip(z: Uint8Array): Promise<Uint8Array> {
  if ('DecompressionStream' in window) return new Uint8Array(await new Response(new Blob([z as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'); // Safari before 16.4
  return gunzipSync(z);
}
