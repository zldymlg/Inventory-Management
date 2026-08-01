interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 40, className = "" }: BrandMarkProps) {
  return (
    <img
      src="/downloads/HJMPLOGO.png"
      alt="HJMP logo"
      width={size}
      height={size}
      className={`block rounded-full object-contain ${className}`.trim()}
    />
  );
}