// Runs the clothing cut-out model off the main thread so the screen never freezes.
importScripts('ort.wasm.min.js');
ort.env.wasm.wasmPaths = new URL('./', self.location.href).href;
ort.env.wasm.numThreads = 1;
const SIZE = 320, MEAN = [.485, .456, .406], STD = [.229, .224, .225];
let session;
// the model is stored in two halves so each file fits GitHub's 25 MB upload limit
async function model() {
  const parts = await Promise.all(['silueta.partaa', 'silueta.partab'].map(async f => {
    const r = await fetch(f);
    if (!r.ok) throw Error('Missing file: ' + f);
    return r.arrayBuffer();
  }));
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
onmessage = async e => {
  const { id, rgba } = e.data;
  try {
    session = session || await ort.InferenceSession.create(await model());
    let max = 1;
    for (let i = 0; i < rgba.length; i += 4) max = Math.max(max, rgba[i], rgba[i + 1], rgba[i + 2]);
    const N = SIZE * SIZE, input = new Float32Array(3 * N);
    for (let p = 0; p < N; p++)
      for (let c = 0; c < 3; c++) input[c * N + p] = (rgba[p * 4 + c] / max - MEAN[c]) / STD[c];
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
    const d = out[session.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity;
    for (let p = 0; p < N; p++) { lo = Math.min(lo, d[p]); hi = Math.max(hi, d[p]); }
    const mask = new Uint8ClampedArray(N);
    // hi is the raw score: near zero means the model found no subject at all
    for (let p = 0; p < N; p++) mask[p] = (d[p] - lo) / (hi - lo || 1) * 255;
    postMessage({ id, mask, confidence: hi }, [mask.buffer]);
  } catch (err) {
    session = null;
    postMessage({ id, error: String(err && err.message || err) });
  }
};
