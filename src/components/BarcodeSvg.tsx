import { useMemo } from 'react';

// ISO/IEC 15417 Code 128 bar/space module patterns (values 0..106)
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322',
  '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231',
  '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222',
  '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123',
  '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131',
  '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123',
  '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422',
  '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211',
  '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112',
  '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141',
  '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214',
  '211232', '2331112',
];

function encodeCode128B(text: string): {
  bars: { x: number; width: number }[];
  totalWidth: number;
} {
  const sanitized = (text || 'SKU').replace(/[^\x20-\x7E]/g, '-');
  const startCode = 104; // Start B
  const values: number[] = [startCode];

  let checksum = startCode;
  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    values.push(val);
    checksum += val * (i + 1);
  }
  values.push(checksum % 103);
  values.push(106); // Stop

  const quietZone = 8;
  let cursor = quietZone;
  const bars: { x: number; width: number }[] = [];

  values.forEach((codeVal) => {
    const pattern = CODE128_PATTERNS[codeVal] || CODE128_PATTERNS[0];
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  });

  return { bars, totalWidth: cursor + quietZone };
}

interface BarcodeSvgProps {
  value: string;
  height?: number;
  className?: string;
}

export function BarcodeSvg({
  value,
  height = 42,
  className = '',
}: BarcodeSvgProps) {
  const { bars, totalWidth } = useMemo(() => encodeCode128B(value), [value]);

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Barcode ${value}`}
      className={`bg-white ${className}`}
    >
      <rect x={0} y={0} width={totalWidth} height={height} fill="#FFFFFF" />
      {bars.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x}
          y={0}
          width={bar.width}
          height={height}
          fill="#111827"
        />
      ))}
    </svg>
  );
}
