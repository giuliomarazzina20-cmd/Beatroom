import { BoxParser, createFile, type MP4BoxBuffer, type BoxKind } from "mp4box";

/** Copy the final AAC mix out of a video container, without decoding or changing levels. */
export async function extractM4a(source: Blob): Promise<Blob> {
  const input = createFile();
  const output = createFile();
  return new Promise(async (resolve, reject) => {
    let trackId: number | undefined;
    input.onError = () => reject(new Error("mp4"));
    input.onReady = (info) => {
      const track = info.audioTracks.find((t) => t.codec.startsWith("mp4a"));
      if (!track) { reject(new Error("No AAC track")); return; }
      const entry = input.getTrackById(track.id)?.mdia.minf.stbl.stsd.entries[0];
      if (!entry) { reject(new Error("No AAC description")); return; }
      trackId = output.addTrack({ type: "mp4a", hdlr: "soun", timescale: track.timescale, duration: track.duration, media_duration: track.duration, samplerate: track.audio?.sample_rate ?? track.timescale, channel_count: track.audio?.channel_count ?? 2, description_boxes: (entry.boxes ?? []) as BoxKind[] });
      input.setExtractionOptions(track.id, null, { nbSamples: 1000 });
      input.start();
    };
    input.onSamples = (_id, _user, samples) => {
      if (trackId === undefined) return;
      for (const sample of samples) {
        if (!sample.data) { reject(new Error("Missing AAC sample")); return; }
        output.addSample(trackId, sample.data, { duration: sample.duration, dts: sample.dts, cts: sample.cts, is_sync: sample.is_sync });
      }
    };
    try {
      const buffer = await source.arrayBuffer() as MP4BoxBuffer; buffer.fileStart = 0;
      input.appendBuffer(buffer); input.flush();
      if (trackId === undefined) throw new Error("No AAC track");
      const samples = output.getTrackById(trackId)?.samples;
      if (!samples?.length) throw new Error("No AAC samples");
      // A single contiguous fragment avoids reader issues with thousands of tiny fragments.
      output.boxes = output.boxes.filter((box) => box.type !== "moof" && box.type !== "mdat");
      const fragment = output.createMoof(samples);
      fragment.computeSize();
      const run = fragment.trafs[0]?.truns[0];
      if (!run) throw new Error("No AAC fragment");
      run.data_offset = fragment.size + 8;
      output.addBox(fragment);
      const media = new BoxParser.box.mdat();
      const size = samples.reduce((total, sample) => total + sample.size, 0);
      media.data = new Uint8Array(size);
      let offset = 0;
      for (const sample of samples) { if (!sample.data) throw new Error("No AAC data"); media.data.set(sample.data, offset); offset += sample.size; }
      output.addBox(media);
      resolve(new Blob([output.getBuffer().buffer as ArrayBuffer], { type: "audio/mp4" }));
    } catch (error) { reject(error); }
  });
}