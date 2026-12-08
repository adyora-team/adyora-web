/**
 * Standards-compliant ISO/IEC 15417 CODE128-B barcode encoder for 203 DPI thermal labels.
 * Generates exact integer-module black bar coordinates with Start B (104),
 * Modulo-103 checksum, Stop (106), and wide quiet zones.
 */

// Official 107 CODE128 bar/space width patterns (alternating Bar, Space, Bar, Space, Bar, Space; Stop has final Bar)
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', // 104: START CODE B
  '211232', // 105: START CODE C
  '2331112', // 106: STOP
];

export interface Code128Bar {
  x: number;
  width: number;
}

export interface Code128Encoded {
  bars: Code128Bar[];
  totalWidth: number;
  encodedText: string;
}

/**
 * Encodes an ASCII string into CODE128-B with integer bar width (default 2px)
 * and wide quiet zones (default 14 modules = 28px each side) for 203 DPI thermal scanners.
 */
export function encodeCode128B(
  rawText: string,
  options?: { moduleWidth?: number; quietZoneModules?: number }
): Code128Encoded {
  const moduleWidth = Math.max(1, Math.round(options?.moduleWidth ?? 2));
  const quietModules = Math.max(10, Math.round(options?.quietZoneModules ?? 14));

  // Keep printable ASCII 32..126 supported by CODE128-B
  const sanitized = (rawText || 'ADYORA')
    .replace(/[^\x20-\x7E]/g, '')
    .trim() || 'ADYORA';

  const START_B = 104;
  const STOP = 106;

  const codes: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP);

  const bars: Code128Bar[] = [];
  let cursorModules = quietModules;

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i++) {
      const units = Number(pattern[i]);
      const isBar = i % 2 === 0;
      if (isBar) {
        bars.push({
          x: cursorModules * moduleWidth,
          width: units * moduleWidth,
        });
      }
      cursorModules += units;
    }
  }

  const totalWidth = (cursorModules + quietModules) * moduleWidth;
  return { bars, totalWidth, encodedText: sanitized };
}
