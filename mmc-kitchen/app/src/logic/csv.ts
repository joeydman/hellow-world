export function toCSV(rows: (string | number | null | undefined)[][]): string {
  const q = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(q).join(",")).join("\n") + "\n";
}

declare const __PWA__: boolean;
/** False inside the claude.ai artifact, where downloads, printing and Web Share are blocked. */
export const CAN_DOWNLOAD = typeof __PWA__ === "undefined" ? true : __PWA__;
let fallback: ((name: string, text: string) => void) | null = null;
export const setDownloadFallback = (f: (name: string, text: string) => void) => { fallback = f; };

export function download(name: string, text: string, type = "text/csv") {
  if (!CAN_DOWNLOAD && fallback) return fallback(name, text);
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function share(title: string, text: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (CAN_DOWNLOAD && navigator.share) { await navigator.share({ title, text }); return "shared"; }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
