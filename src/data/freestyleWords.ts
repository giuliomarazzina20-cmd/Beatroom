/** Editable Italian prompts used only by Solo Record. */
export const FREESTYLE_WORDS = [
  "VETRINA", "STRADA", "NOTTE", "SOGNO", "RITMO", "ORIZZONTE", "SCINTILLA", "VIAGGIO",
  "TEMPESTA", "RESPIRO", "CORAGGIO", "SPECCHIO", "RADICI", "LIBERTÀ", "STELLA", "SILENZIO",
  "CITTÀ", "MEMORIA", "FUTURO", "FINESTRA", "ASFALTO", "ONDA", "DESTINO", "LUCE",
];

export function takeWords(bars: number, random = Math.random) {
  let previous = "";
  return Array.from({ length: Math.ceil(bars / 4) }, () => {
    const candidates = FREESTYLE_WORDS.filter((word) => word !== previous);
    previous = candidates[Math.min(candidates.length - 1, Math.max(0, Math.floor(random() * candidates.length)))] ?? "VETRINA";
    return previous;
  });
}