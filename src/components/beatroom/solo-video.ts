import type { SoloEdit } from "./solo-export";

export function videoTrim(edit: SoloEdit, preroll: number) {
  return { start: Math.max(0, edit.trimStart + preroll), end: Math.max(0, edit.trimEnd + preroll) };
}

/** Compose edited camera footage with the exact offline Review mix, not the raw microphone. */
export async function renderSoloVideo(blob: Blob, mixed: AudioBuffer, edit: SoloEdit, preroll: number) {
  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, AudioBufferSource, Conversion } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  try {
    const conversion = await Conversion.init({ input, output, composable: true, audio: { discard: true }, video: { codec: "avc", bitrate: 2_000_000 }, trim: videoTrim(edit, preroll), copy: false });
    if (!conversion.utilizedTracks.some((t) => t.type === "video")) throw new Error("Video export is unavailable on this browser. Your take is still here.");
    const audio = new AudioBufferSource({ codec: "aac", bitrate: 160_000 });
    output.addAudioTrack(audio);
    await output.start();
    await Promise.all([conversion.execute(), audio.add(mixed).then(() => audio.close())]);
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error("The video file is empty.");
    const result = new Blob([target.buffer], { type: "video/mp4" });
    const check = new Input({ source: new BlobSource(result), formats: ALL_FORMATS });
    try {
      if (!await check.getPrimaryVideoTrack() || !await check.getPrimaryAudioTrack() || Math.abs(await check.computeDuration() - mixed.duration) > .15) throw new Error("The video export is incomplete. Try again.");
    } finally { check.dispose(); }
    return result;
  } catch (error) { await output.cancel().catch(() => {}); throw error; }
  finally { input.dispose(); }
}