import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { Input, BlobSource, ALL_FORMATS, EncodedPacketSink } from "mediabunny";
import { extractM4a } from "./recording-m4a";

async function samples(blob: Blob) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("Missing audio");
    const result: number[][] = [];
    for await (const packet of new EncodedPacketSink(track).packets()) result.push(Array.from(packet.data));
    return result;
  } finally { input.dispose(); }
}

describe("complete AAC mix export", () => {
  it("preserves every encoded sample of a fragmented recording without corruption", async () => {
    const data = await readFile(new URL("./test-fixtures/aac-mix.mp4", import.meta.url));
    const source = new Blob([data]);
    const original = await samples(source);
    const exported = await extractM4a(source);
    expect(exported.type).toBe("audio/mp4");
    expect(original.length).toBeGreaterThan(20);
    expect(await samples(exported)).toEqual(original);
  });
});