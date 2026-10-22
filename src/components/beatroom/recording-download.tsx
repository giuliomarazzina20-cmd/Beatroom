import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "./ui";
import type { Session } from "./data";
import { DOWNLOAD_ERROR, deliverRecording, exportFormat, prepareRecordingExport, recordingFilename } from "./recording-export";

export function RecordingDownload({ recording, compact = false }: { recording: Session; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [file, setFile] = useState<Blob | null>(null);
  const controller = useRef<AbortController | null>(null);
  const delivering = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  const close = () => { controller.current?.abort(); controller.current = null; setOpen(false); setFile(null); setBusy(false); setError(false); };
  const prepare = async () => {
    if (controller.current || !recording.audioPath) return;
    const current = new AbortController(); controller.current = current;
    setOpen(true); setBusy(true); setError(false);
    try { const blob = await prepareRecordingExport(recording.audioPath, recording.mime, current.signal); if (!current.signal.aborted) setFile(blob); }
    catch (failure) { if (!current.signal.aborted) { console.warn("[recording export]", failure instanceof Error ? failure.message : "Preparation failed"); setError(true); } }
    finally { if (controller.current === current) { controller.current = null; setBusy(false); } }
  };
  const download = async () => {
    if (!file || delivering.current) return;
    delivering.current = true;
    try { await deliverRecording(file, recordingFilename(recording.title, exportFormat(file.type, "").ext)); close(); }
    catch { setError(true); }
    finally { delivering.current = false; }
  };
  if (!recording.audioPath) return null;
  return <>
    <Button variant="secondary" size={compact ? "icon" : "default"} aria-label={`Download ${recording.title}`} title="Download audio" onClick={() => void prepare()} className={compact ? "h-9 w-9 shrink-0 rounded-full" : "h-auto min-w-0 flex-1 rounded-full py-3 text-sm"}><Download className="h-4 w-4" />{!compact && "Download"}</Button>
    {open && <Modal onClose={close}>
      <h2 className="break-words font-display text-xl font-bold">{recording.title}</h2>
      {busy && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Preparing download…</p>}
      {error && <p role="alert" className="mt-4 text-sm text-primary">{DOWNLOAD_ERROR}</p>}
      <div className="mt-5 flex gap-2"><Button variant="secondary" onClick={close} className="flex-1 rounded-full">Cancel</Button><Button disabled={busy} onClick={() => void (file ? download() : prepare())} className="flex-1 rounded-full"><Download className="h-4 w-4" />{error ? "Try again" : "Download"}</Button></div>
    </Modal>}
  </>;
}