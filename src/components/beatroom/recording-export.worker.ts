import { Mp3Encoder } from "@breezystack/lamejs";

self.onmessage = (event: MessageEvent<{ channels: Float32Array[]; sampleRate: number }>) => {
  try {
    const { channels, sampleRate } = event.data;
    const left = channels[0];
    if (!left) throw new Error("No audio");
    const encoder = new Mp3Encoder(channels.length, sampleRate, 192);
    const bytes: ArrayBuffer[] = [];
    let reported = -1;
    const pcm = (values: Float32Array) => Int16Array.from(values, (v) => Math.round(Math.max(-1, Math.min(1, v)) * (v < 0 ? 32768 : 32767)));
    for (let i = 0; i < left.length; i += 1152) {
      const chunk = encoder.encodeBuffer(pcm(left.subarray(i, i + 1152)), channels[1] ? pcm(channels[1].subarray(i, i + 1152)) : undefined);
      if (chunk.length) bytes.push(chunk.slice().buffer as ArrayBuffer);
      const progress = Math.floor(Math.min(left.length, i + 1152) / left.length * 100);
      if (progress !== reported) { reported = progress; self.postMessage({ progress: progress / 100 }); }
    }
    const end = encoder.flush();
    if (end.length) bytes.push(end.slice().buffer as ArrayBuffer);
    self.postMessage({ bytes }, { transfer: bytes });
  } catch { self.postMessage({ error: "encode" }); }
};