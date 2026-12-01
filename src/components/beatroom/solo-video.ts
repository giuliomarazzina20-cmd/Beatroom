import type { SoloEdit } from "./solo-export";

export function videoTrim(edit: SoloEdit, preroll: number) {
  return { start: Math.max(0, edit.trimStart + preroll), end: Math.max(0, edit.trimEnd + preroll) };
}

/** How a camera frame sits in the 9:16 box: cover while the centered crop keeps at least 70% of the picture, else contain (black bars instead of a cut face). */
export function frameFit(width: number, height: number): "cover" | "contain" {
  if (!(width > 0) || !(height > 0)) return "cover";
  const kept = width / height > 9 / 16 ? (height * 9 / 16) / width : (width * 16 / 9) / height;
  return kept >= .7 ? "cover" : "contain";
}
/** Preview mirroring follows the camera that is really active; the requested one is only the fallback. */
export function mirrorsPreview(actual: string | undefined, requested: "user" | "environment") {
  return (actual === "user" || actual === "environment" ? actual : requested) === "user";
}

/** Centered 9:16 region of a frame, matching the object-cover preview; even sizes for the encoders. */
export function portraitCrop(width: number, height: number) {
  const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
  const w = even(Math.min(width, height * 9 / 16)), h = even(Math.min(height, w * 16 / 9));
  return { left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2), width: w, height: h };
}

/** Compose edited camera footage with the exact offline Review mix, not the raw microphone. */
export async function renderSoloVideo(blob: Blob, mixed: AudioBuffer, edit: SoloEdit, preroll: number, onProgress?: (progress: number) => void, mirrored = false) {
  const loadedAt = performance.now();
  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, AudioBufferSource, AudioSampleSink, VideoSampleSink, Conversion, canEncodeVideo, canEncodeAudio } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  console.debug("[solo-export] video dependencies", { ms: performance.now() - loadedAt });
  const target = new BufferTarget();
  const mp4 = await canEncodeVideo("avc") && await canEncodeAudio("aac");
  if (!mp4 && (!await canEncodeVideo("vp8") || !await canEncodeAudio("opus"))) { input.dispose(); throw new Error("This browser cannot encode the video. Your take is still here."); }
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  try {
    // Same centered vertical framing the user saw while recording and in Review.
    const source = await input.getPrimaryVideoTrack();
    const sw = source ? await source.getDisplayWidth() : 0, sh = source ? await source.getDisplayHeight() : 0;
    // Very different formats (e.g. landscape) are saved whole, exactly as the letterboxed preview showed them.
    const crop = source && frameFit(sw, sh) === "cover" ? portraitCrop(sw, sh) : null;
    // Bake the take's preview orientation into pixels, not optional player metadata.
    // Centered crop/letterbox is symmetric; interface overlays are not in the raw footage.
    const conversion = await Conversion.init({ input, output, composable: true, audio: { discard: true }, video: { codec: mp4 ? "avc" : "vp8", bitrate: 2_000_000, flip: mirrored, allowTransformationMetadata: false, ...(crop ? { crop } : {}) }, trim: videoTrim(edit, preroll), copy: false });
    // Conversion progress measures processed timestamps, not upload or the final operation.
    let lastPercent = -1;
    conversion.onProgress = (progress) => {
      const percent = Math.floor(progress * 100);
      if (percent !== lastPercent) { lastPercent = percent; onProgress?.(progress); }
    };
    if (!conversion.utilizedTracks.some((t) => t.type === "video")) throw new Error("Video export is unavailable on this browser. Your take is still here.");
    const audio = new AudioBufferSource({ codec: mp4 ? "aac" : "opus", bitrate: 160_000 });
    output.addAudioTrack(audio);
    await output.start();
    await Promise.all([conversion.execute(), audio.add(mixed).then(() => audio.close())]);
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error("The video file is empty.");
    const result = new Blob([target.buffer], { type: mp4 ? "video/mp4" : "video/webm" });
    const check = new Input({ source: new BlobSource(result), formats: ALL_FORMATS });
    try {
      const videoTrack = await check.getPrimaryVideoTrack(), audioTrack = await check.getPrimaryAudioTrack();
      if (!videoTrack || !audioTrack || (await check.getAudioTracks()).length !== 1 || Math.abs(await check.computeDuration() - mixed.duration) > .15) throw new Error("The video export is incomplete. Try again.");
      // Decode head and tail from the actual encoded media, not just container metadata.
      const videos = new VideoSampleSink(videoTrack), audios = new AudioSampleSink(audioTrack);
      for (const time of [Math.min(.1, mixed.duration / 2), Math.max(0, mixed.duration - .1)]) {
        const frame = await videos.getSample(time), sample = await audios.getSample(time);
        try { if (!frame || !sample) throw new Error("The video export cannot be played completely."); }
        finally { frame?.close(); sample?.close(); }
      }
    } finally { check.dispose(); }
    return result;
  } catch (error) { await output.cancel().catch(() => {}); throw error; }
  finally { input.dispose(); }
}