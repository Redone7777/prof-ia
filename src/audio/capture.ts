import { downsample, floatToPcm16, pcm16ToBase64 } from "./pcm.ts";

const TARGET_RATE = 16000;
const CHUNK_SAMPLES = 640; // 40 ms à 16 kHz

/** Capture le micro et envoie des paquets PCM16 16 kHz en base64. */
export async function startCapture(onChunk: (b64: string) => void): Promise<{ stop(): void; level(): number }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule(new URL("./capture-worklet.js", import.meta.url));
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "capture-processor");
  let pending: number[] = [];
  let lastLevel = 0;

  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    const frame = e.data;
    let sum = 0;
    for (const s of frame) sum += s * s;
    lastLevel = Math.sqrt(sum / frame.length);
    for (const s of downsample(frame, ctx.sampleRate, TARGET_RATE)) pending.push(s);
    while (pending.length >= CHUNK_SAMPLES) {
      onChunk(pcm16ToBase64(floatToPcm16(Float32Array.from(pending.slice(0, CHUNK_SAMPLES)))));
      pending = pending.slice(CHUNK_SAMPLES);
    }
  };
  source.connect(node);

  return {
    stop() {
      node.port.onmessage = null;
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      lastLevel = 0;
    },
    level: () => Math.min(1, lastLevel * 4),
  };
}
