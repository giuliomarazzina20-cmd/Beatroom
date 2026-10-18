/// <reference types="bun" />
import { test, expect } from "bun:test";
import { switchCameraStream } from "./camera-switch";

function stream(id: string) {
  const track = { stopped: false, getSettings: () => ({ deviceId: id }), stop() { this.stopped = true; } };
  return { track, value: { getVideoTracks: () => [track] } as unknown as MediaStream };
}

test("front/rear/front changes only video capture and preserves the original until replacement", async () => {
  const front = stream("front"); const rear = stream("rear");
  const requests: MediaStreamConstraints[] = [];
  const media = { enumerateDevices: async () => [], getUserMedia: async (c: MediaStreamConstraints) => { requests.push(c); return requests.length === 1 ? rear.value : front.value; } };
  const first = await switchCameraStream(front.value, "user", media);
  expect(first.facing).toBe("environment"); expect(first.stream).toBe(rear.value);
  expect(front.track.stopped).toBe(false);
  const second = await switchCameraStream(first.stream, first.facing, media);
  expect(second.facing).toBe("user");
  expect(requests.every((r) => r.audio === false)).toBe(true);
});

test("missing rear camera does not stop the active front camera", async () => {
  const front = stream("front");
  const media = { enumerateDevices: async () => [], getUserMedia: async () => { throw { name: "OverconstrainedError" }; } };
  await expect(switchCameraStream(front.value, "user", media)).rejects.toEqual({ name: "OverconstrainedError" });
  expect(front.track.stopped).toBe(false);
});

test("single-camera devices restore front capture if rear acquisition fails", async () => {
  const front = stream("front"); const restored = stream("front"); let attempts = 0;
  const media = { enumerateDevices: async () => [], getUserMedia: async () => { attempts++; if (attempts < 3) throw { name: "NotReadableError" }; return restored.value; } };
  const result = await switchCameraStream(front.value, "user", media);
  expect(front.track.stopped).toBe(true); expect(result.switched).toBe(false);
  expect(result.facing).toBe("user"); expect(result.stream).toBe(restored.value);
});