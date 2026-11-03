import { Input } from "@/components/ui/input";
import { freestyleNameError, type SoloTake } from "./solo-take";
import { useSoloRecord } from "./solo-record-state";

export function SoloNameField({ take, disabled = false, prefix }: { take: SoloTake; disabled?: boolean; prefix: string }) {
  const { patchTake } = useSoloRecord();
  const name = take.name ?? "";
  const error = freestyleNameError(name);
  const id = `${prefix}-${take.id}`;
  return <div className="min-w-0">
    <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">Freestyle name</label>
    <Input id={id} value={name} disabled={disabled} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
      onChange={(e) => patchTake(take.id, { name: e.target.value })}
      onBlur={() => { if (!error) patchTake(take.id, { name: name.trim() }); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="mt-1 h-12 w-full min-w-0 text-base" />
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-primary">{error}</p>}
    {take.saved?.title !== undefined && take.saved.title !== name.trim() && <p className="mt-1 text-xs text-muted-foreground">Name changed in this session · library name unchanged.</p>}
  </div>;
}