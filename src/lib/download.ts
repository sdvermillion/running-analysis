// Saves `blob` through the browser as `filename`.
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Not straight away: some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
