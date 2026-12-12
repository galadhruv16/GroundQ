/**
 * Triggers a browser file download from an in-memory string or Blob and
 * revokes the object URL afterwards to avoid memory leaks.
 */
export function triggerBlobDownload(
  content: BlobPart,
  filename: string,
  mimeType = 'application/octet-stream',
): void {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
