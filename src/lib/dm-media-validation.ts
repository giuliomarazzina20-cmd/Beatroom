export const DM_MEDIA_BUCKET = "dm-media";
export const DM_MEDIA_MAX = 200 * 1024 * 1024;
export type MediaKind = "photo" | "video" | "voice";
export const DM_VOICE_MAX = 10 * 1024 * 1024;
export const DM_VOICE_SECONDS = 300;
export type MediaInfo = { kind: MediaKind; mime: string; ext: string; width: number; height: number; duration: number | null };
const formats: Record<string, { kind: MediaKind; mime: string; extensions: string[] }> = {
  jpeg: { kind: "photo", mime: "image/jpeg", extensions: ["jpg", "jpeg"] },
  png: { kind: "photo", mime: "image/png", extensions: ["png"] },
  gif: { kind: "photo", mime: "image/gif", extensions: ["gif"] },
  webp: { kind: "photo", mime: "image/webp", extensions: ["webp"] },
  mp4: { kind: "video", mime: "video/mp4", extensions: ["mp4", "m4v"] },
  mov: { kind: "video", mime: "video/quicktime", extensions: ["mov"] },
  webm: { kind: "video", mime: "video/webm", extensions: ["webm"] },
};
export function checkMediaSize(size: number) {
  if (!Number.isInteger(size) || size <= 0) throw new Error("This file is empty.");
  if (size > DM_MEDIA_MAX) throw new Error("Maximum file size is 200 MB.");
}
export function identifyMedia(bytes: Uint8Array, name: string, declared: string) {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  let key = "";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) key = "jpeg";
  else if (ascii(1, 4) === "PNG" && bytes[0] === 137 && bytes[4] === 13 && bytes[5] === 10) key = "png";
  else if (["GIF87a", "GIF89a"].includes(ascii(0, 6))) key = "gif";
  else if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") key = "webp";
  else if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (brand === "qt  ") key = "mov";
    else if (["isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "MSNV", "dash"].includes(brand)) key = "mp4";
  } else if (bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163 && ascii(0, Math.min(512, bytes.length)).includes("webm")) key = "webm";
  const declaredAudio = declared.toLowerCase().startsWith("audio/");
  if (declaredAudio) {
    const ext = name.toLowerCase().split(".").pop() ?? "";
    const voice = key === "webm" && ext === "webm" ? { kind: "voice" as const, mime: "audio/webm", ext } : (key === "mp4" || ascii(4, 8) === "ftyp") && ext === "m4a" ? { kind: "voice" as const, mime: "audio/mp4", ext } : null;
    if (!voice || declared.toLowerCase().split(";")[0] !== voice.mime) throw new Error("Unsupported voice message format.");
    return voice;
  }
  const format = formats[key];
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (!format || !format.extensions.includes(ext)) throw new Error("Unsupported or mismatched file. Choose a JPEG, PNG, GIF, WebP, MP4, MOV or WebM file.");
  const mime = declared.toLowerCase().split(";")[0] ?? "";
  if (mime && mime !== "application/octet-stream" && mime !== format.mime && !(key === "jpeg" && mime === "image/jpg") && !(key === "mp4" && mime === "video/x-m4v")) throw new Error("The file type doesn't match its contents.");
  return { kind: format.kind, mime: format.mime, ext };
}