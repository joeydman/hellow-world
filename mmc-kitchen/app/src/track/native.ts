/** Android-only features, loaded on demand so the web builds never pull them in. */

export const IS_ANDROID = typeof __ANDROID__ !== "undefined" && __ANDROID__;

/**
 * Scan a product barcode with Google's code scanner (ML Kit). It runs in a Google Play services screen,
 * so the app needs no camera permission and no image ever reaches this app.
 * Returns the code, null when cancelled, or an error message.
 */
export async function scanBarcode(): Promise<{ code: string | null; error?: string }> {
  if (!IS_ANDROID) return { code: null, error: "Scanning works in the Android app. Type the barcode numbers instead." };
  try {
    const { BarcodeScanner, BarcodeFormat } = await import("@capacitor-mlkit/barcode-scanning");
    const { supported } = await BarcodeScanner.isSupported();
    if (!supported) return { code: null, error: "This phone does not support the scanner. Type the barcode numbers instead." };
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule();
      return { code: null, error: "Downloading the scanner from Google Play services. Try again in a minute." };
    }
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE] });
    return { code: barcodes[0]?.rawValue ?? null };
  } catch (e) {
    const msg = String((e as Error)?.message || e);
    if (/cancel/i.test(msg)) return { code: null };
    return { code: null, error: `Scanner error: ${msg}` };
  }
}
