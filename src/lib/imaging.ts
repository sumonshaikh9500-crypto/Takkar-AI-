export interface PreviewFilter {
  id: string;
  label: string;
  css: string;
}

export const FILTERS: PreviewFilter[] = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'cinematic', label: 'Cinematic', css: 'contrast(1.15) saturate(0.85) brightness(0.95) hue-rotate(-8deg)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.4) contrast(1.1)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.1)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.35) saturate(1.2) brightness(1.02)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(18deg) saturate(1.1) brightness(1.02)' },
];

export function applyPreviewFilter(
  src: string,
  filterId: string
): Promise<HTMLCanvasElement> {
  const filter = FILTERS.find((f) => f.id === filterId);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.filter = filter?.css && filter.css !== 'none' ? filter.css : 'none';
      ctx.drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}
