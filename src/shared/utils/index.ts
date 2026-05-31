export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function generateFilename(originalUrl: string): string {
  try {
    const pathname = new URL(originalUrl).pathname;
    const base = pathname.split('/').pop()?.replace(/\.[^.]+$/, '') ?? 'image';
    return `${base}-nobg.png`;
  } catch {
    return `image-nobg-${Date.now()}.png`;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
