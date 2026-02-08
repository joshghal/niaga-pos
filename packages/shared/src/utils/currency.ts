/**
 * Format number as Indonesian Rupiah.
 */
export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Convert number to Indonesian words (terbilang).
 * e.g. 1500000 → "satu juta lima ratus ribu"
 */
export function terbilang(n: number): string {
  if (n === 0) return 'nol';

  const satuan = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];

  if (n < 0) return 'minus ' + terbilang(Math.abs(n));
  if (n < 12) return satuan[n]!;
  if (n < 20) return satuan[n - 10] + ' belas';
  if (n < 100) return satuan[Math.floor(n / 10)] + ' puluh' + (n % 10 ? ' ' + terbilang(n % 10) : '');
  if (n < 200) return 'seratus' + (n % 100 ? ' ' + terbilang(n % 100) : '');
  if (n < 1000) return satuan[Math.floor(n / 100)] + ' ratus' + (n % 100 ? ' ' + terbilang(n % 100) : '');
  if (n < 2000) return 'seribu' + (n % 1000 ? ' ' + terbilang(n % 1000) : '');
  if (n < 1_000_000) return terbilang(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + terbilang(n % 1000) : '');
  if (n < 1_000_000_000) return terbilang(Math.floor(n / 1_000_000)) + ' juta' + (n % 1_000_000 ? ' ' + terbilang(n % 1_000_000) : '');
  if (n < 1_000_000_000_000) return terbilang(Math.floor(n / 1_000_000_000)) + ' milyar' + (n % 1_000_000_000 ? ' ' + terbilang(n % 1_000_000_000) : '');
  return terbilang(Math.floor(n / 1_000_000_000_000)) + ' triliun' + (n % 1_000_000_000_000 ? ' ' + terbilang(n % 1_000_000_000_000) : '');
}
