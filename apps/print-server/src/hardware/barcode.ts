const GS = '\x1D';

// ESC/POS barcode types
const BARCODE_TYPES = {
  code39: 4,
  code128: 73,
  ean13: 2,
  ean8: 3,
} as const;

export function printBarcodeCommand(
  code: string,
  type: keyof typeof BARCODE_TYPES = 'code128',
  height = 80,
  width = 2,
): string {
  const parts: string[] = [];
  // Set barcode height
  parts.push(`${GS}h${String.fromCharCode(height)}`);
  // Set barcode width
  parts.push(`${GS}w${String.fromCharCode(width)}`);
  // Print HRI characters below barcode
  parts.push(`${GS}H\x02`);
  // Print barcode
  const barcodeType = BARCODE_TYPES[type];
  if (type === 'code128') {
    // Code 128 uses GS k m n d1...dn
    parts.push(
      `${GS}k${String.fromCharCode(barcodeType)}${String.fromCharCode(code.length)}${code}`,
    );
  } else {
    // Other types use GS k m d1...dn NUL
    parts.push(`${GS}k${String.fromCharCode(barcodeType)}${code}\x00`);
  }
  return parts.join('');
}
