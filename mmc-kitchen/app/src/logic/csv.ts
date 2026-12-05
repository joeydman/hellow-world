export function toCSV(rows: (string | number | null | undefined)[][]): string {
  const q = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(q).join(",")).join("\n") + "\n";
}

declare const __PWA__: boolean;
declare const __ANDROID__: boolean;
/** True in the Android app: files are saved and shared through the Android share sheet. */
export const NATIVE = typeof __ANDROID__ !== "undefined" && __ANDROID__;
/** False inside the claude.ai artifact and the Android app, where browser downloads and printing do not work. */
export const CAN_DOWNLOAD = typeof __PWA__ === "undefined" ? true : __PWA__;
/** Exporting a file works in the PWA (download) and the Android app (share sheet). */
export const CAN_EXPORT_FILE = CAN_DOWNLOAD || NATIVE;

async function nativeSave(name: string, text: string): Promise<void> {
  const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [res.uri], dialogTitle: `Save or send ${name}` });
}
let fallback: ((name: string, text: string) => void) | null = null;
export const setDownloadFallback = (f: (name: string, text: string) => void) => { fallback = f; };

export function download(name: string, text: string, type = "text/csv") {
  if (NATIVE) { nativeSave(name, text).catch(() => fallback?.(name, text)); return; }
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
    if (NATIVE) {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title, text, dialogTitle: title });
      return "shared";
    }
    if (CAN_DOWNLOAD && navigator.share) { await navigator.share({ title, text }); return "shared"; }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
