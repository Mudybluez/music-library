// Dynamic background palette extraction (the CLAUDE.md "живой" blurred
// backdrop that follows the current album cover). Downscales the artwork on
// a canvas and picks a vibrant + a dark dominant color. When the image is
// CORS-tainted or fails to load we fall back to a deterministic palette
// hashed from the track id, so the gradient always changes per track.

import type { Palette } from './types';

const SAMPLE = 24;

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

/** Deterministic pleasant gradient from an arbitrary string. */
export function hashPalette(seed: string): Palette {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const hue = ((hash % 360) + 360) % 360;
  const hue2 = (hue + 40 + (((hash >> 8) % 60) + 60) % 60) % 360;
  return {
    start: hsl(hue, 0.65, 0.45),
    end: hsl(hue2, 0.7, 0.22),
  };
}

export function extractPalette(imageUrl: string, seed: string): Promise<Palette> {
  return new Promise((resolve) => {
    const fallback = () => resolve(hashPalette(seed));
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE;
        canvas.height = SAMPLE;
        const ctx = canvas.getContext('2d');
        if (!ctx) return fallback();
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        // Throws when the image is CORS-tainted.
        const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);

        let vib: { score: number; h: number; s: number; l: number } | null = null;
        let dark: { score: number; h: number; s: number; l: number } | null = null;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
          const vibScore = s * (1 - Math.abs(l - 0.5) * 2);
          if (!vib || vibScore > vib.score) vib = { score: vibScore, h, s, l };
          const darkScore = s * (1 - l);
          if (!dark || darkScore > dark.score) dark = { score: darkScore, h, s, l };
        }

        if (!vib || !dark || vib.s < 0.08) return fallback();

        resolve({
          start: hsl(vib.h, Math.min(0.85, vib.s + 0.1), Math.min(0.6, Math.max(0.35, vib.l))),
          end: hsl(dark.h, Math.min(0.8, dark.s + 0.05), Math.min(0.28, Math.max(0.14, dark.l * 0.6))),
        });
      } catch {
        fallback();
      }
    };
    img.onerror = fallback;
    img.src = imageUrl;
  });
}
