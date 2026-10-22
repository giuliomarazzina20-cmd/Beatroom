import { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget, Conversion } from "mediabunny";

/** Remux the original final AAC mix, without changing its samples or volume. */
export async function extractM4a(source: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const target = new BufferTarget();
  try {
    const audio = await input.getPrimaryAudioTrack();
    if (audio?.codec !== "aac") throw new Error("No AAC track");
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const conversion = await Conversion.init({ input, output, tracks: "primary", video: { discard: true }, copy: { mode: "forced" } });
    if (!conversion.isValid) throw new Error("No AAC export");
    await conversion.execute();
    if (!target.buffer?.byteLength) throw new Error("Empty AAC export");
    return new Blob([target.buffer], { type: "audio/mp4" });
  } finally { input.dispose(); }
}