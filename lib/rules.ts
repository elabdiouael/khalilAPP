/** The portal's published limits for the passport attachment. */
export const LIMITS = {
  minWidth: 400,
  maxWidth: 1200,
  minHeight: 400,
  maxHeight: 2000,
  // Decimal megabyte: stays valid whether the portal counts 1,000,000 or 1,048,576.
  maxBytes: 1_000_000,
  minMonthsValid: 6,
} as const;

export type Fit = {
  /** Final image size. */
  width: number;
  height: number;
  /** Size of the picture inside it. Smaller only when white padding is needed. */
  drawWidth: number;
  drawHeight: number;
  upscaled: boolean;
  padded: boolean;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Largest size inside the limits that keeps proportions and avoids enlarging. */
export function fitSize(w: number, h: number): Fit {
  const max = Math.min(LIMITS.maxWidth / w, LIMITS.maxHeight / h);
  let scale = Math.min(1, max);
  if (w * scale < LIMITS.minWidth || h * scale < LIMITS.minHeight) {
    scale = Math.min(max, Math.max(LIMITS.minWidth / w, LIMITS.minHeight / h));
  }
  const drawWidth = clamp(Math.round(w * scale), 1, LIMITS.maxWidth);
  const drawHeight = clamp(Math.round(h * scale), 1, LIMITS.maxHeight);
  const width = Math.max(LIMITS.minWidth, drawWidth);
  const height = Math.max(LIMITS.minHeight, drawHeight);
  return {
    width,
    height,
    drawWidth,
    drawHeight,
    upscaled: scale > 1,
    padded: width !== drawWidth || height !== drawHeight,
  };
}

export function meetsLimits(width: number, height: number, bytes: number) {
  return (
    width >= LIMITS.minWidth &&
    width <= LIMITS.maxWidth &&
    height >= LIMITS.minHeight &&
    height <= LIMITS.maxHeight &&
    bytes <= LIMITS.maxBytes
  );
}

/** Adds months to a YYYY-MM-DD date, clamping to the end of shorter months. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

export function expiryIsValid(expiry: string, arrival: string) {
  return expiry >= addMonths(arrival, LIMITS.minMonthsValid);
}
