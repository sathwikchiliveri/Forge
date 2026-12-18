export type BarcodeFormat = 'ean13' | 'ean8' | 'upc_a' | 'upc_e';
export type ValidatedBarcode = { value: string; format: BarcodeFormat };

const FORMAT_LENGTHS: Record<BarcodeFormat, number> = { ean13: 13, ean8: 8, upc_a: 12, upc_e: 8 };

function hasValidCheckDigit(value: string): boolean {
  if (!/^\d+$/.test(value) || value.length < 2) return false;
  const digits = value.slice(0, -1).split('').reverse().map(Number);
  const sum = digits.reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(value.at(-1));
}

export function expandUpcE(value: string): string | null {
  if (!/^\d{8}$/.test(value) || !['0', '1'].includes(value[0] ?? '')) return null;
  const ns = value[0] ?? '';
  const d = value.slice(1, 7);
  const check = value[7] ?? '';
  const d1 = d[0] ?? ''; const d2 = d[1] ?? ''; const d3 = d[2] ?? '';
  const d4 = d[3] ?? ''; const d5 = d[4] ?? ''; const d6 = d[5] ?? '';
  let body: string;
  if (['0', '1', '2'].includes(d6)) body = `${ns}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === '3') body = `${ns}${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === '4') body = `${ns}${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${ns}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${body}${check}`;
}

export function validateBarcode(input: string, preferredFormat?: BarcodeFormat): ValidatedBarcode | null {
  const value = input.trim().replace(/[\s-]/g, '');
  if (!/^\d+$/.test(value)) return null;
  const candidates: BarcodeFormat[] = preferredFormat ? [preferredFormat] : value.length === 8 ? ['ean8', 'upc_e'] : value.length === 12 ? ['upc_a'] : value.length === 13 ? ['ean13'] : [];
  for (const format of candidates) {
    if (value.length !== FORMAT_LENGTHS[format]) continue;
    if (format === 'upc_e') {
      const expanded = expandUpcE(value);
      if (expanded && hasValidCheckDigit(expanded)) return { value, format };
    } else if (hasValidCheckDigit(value)) return { value, format };
  }
  return null;
}

export function barcodeFormatLabel(format: BarcodeFormat): string {
  return ({ ean13: 'EAN-13', ean8: 'EAN-8', upc_a: 'UPC-A', upc_e: 'UPC-E' })[format];
}

export function cameraPermissionAction(permission: { granted: boolean; canAskAgain: boolean } | null): 'ready' | 'request' | 'settings' {
  if (permission?.granted) return 'ready';
  return permission?.canAskAgain === false ? 'settings' : 'request';
}

export function selectedGalleryImageUri(result: { canceled: boolean; assets?: readonly { uri: string }[] | null }): string | null {
  return result.canceled ? null : result.assets?.[0]?.uri ?? null;
}

export class BarcodeScanGuard {
  private locked = false;
  acquire(): boolean { if (this.locked) return false; this.locked = true; return true; }
  release(): void { this.locked = false; }
}
