// Lightweight deterministic black-and-white QR-style graphic.
// Not a scannable QR — a faithful visual stand-in that stays strictly monochrome.

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const MODULES = 25;

/** Returns the list of "on" module coordinates for a value. */
export function qrModules(value: string): { x: number; y: number }[] {
  const isFinder = (r: number, c: number) => {
    const inBox = (br: number, bc: number) =>
      r >= br && r < br + 7 && c >= bc && c < bc + 7;
    return inBox(0, 0) || inBox(0, MODULES - 7) || inBox(MODULES - 7, 0);
  };

  const finderOn = (r: number, c: number) => {
    const local = (br: number, bc: number) => {
      const rr = r - br;
      const cc = c - bc;
      if (rr === 0 || rr === 6 || cc === 0 || cc === 6) return true;
      if (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4) return true;
      return false;
    };
    if (r < 7 && c < 7) return local(0, 0);
    if (r < 7 && c >= MODULES - 7) return local(0, MODULES - 7);
    if (r >= MODULES - 7 && c < 7) return local(MODULES - 7, 0);
    return false;
  };

  const rects: { x: number; y: number }[] = [];
  const seed = hashString(value);
  for (let r = 0; r < MODULES; r++) {
    for (let c = 0; c < MODULES; c++) {
      if (isFinder(r, c)) {
        if (finderOn(r, c)) rects.push({ x: c, y: r });
        continue;
      }
      const bit = hashString(`${seed}:${r}:${c}`) & 1;
      if (bit) rects.push({ x: c, y: r });
    }
  }
  return rects;
}

/** Returns standalone SVG markup for a value (usable for export / rasterizing). */
export function qrSvgMarkup(value: string, size = 180): string {
  const cell = size / MODULES;
  const rects = qrModules(value)
    .map(
      (m) =>
        `<rect x="${m.x * cell}" y="${m.y * cell}" width="${cell}" height="${cell}" fill="#000000"/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#ffffff"/>${rects}</svg>`;
}

interface QRCodeProps {
  value: string;
  size?: number;
  className?: string;
  id?: string;
}

export function QRCode({ value, size = 180, className = "", id }: QRCodeProps) {
  const cell = size / MODULES;
  const rects = qrModules(value);

  return (
    <svg
      id={id}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={size} height={size} fill="#ffffff" />
      {rects.map((m, i) => (
        <rect
          key={i}
          x={m.x * cell}
          y={m.y * cell}
          width={cell}
          height={cell}
          fill="#000000"
        />
      ))}
    </svg>
  );
}
