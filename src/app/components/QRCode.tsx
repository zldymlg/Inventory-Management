import { useEffect, useState } from "react";
import QRCodeLib from "qrcode";

/** Returns standalone SVG markup for a value (usable for export / rasterizing). */
export async function qrSvgMarkup(value: string, size = 180): Promise<string> {
  return QRCodeLib.toString(value, {
    type: "svg",
    width: size,
    margin: 1,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

interface QRCodeProps {
  value: string;
  size?: number;
  className?: string;
  id?: string;
}

export function QRCode({ value, size = 180, className = "", id }: QRCodeProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCodeLib.toString(value, {
      type: "svg",
      width: size,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup("");
      });
    return () => {
      cancelled = true;
    };
  }, [size, value]);

  if (!svgMarkup) {
    return <div id={id} className={className} style={{ width: size, height: size, background: "#fff" }} />;
  }

  return (
    <div
      id={id}
      className={className}
      role="img"
      aria-label={`QR code for ${value}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
