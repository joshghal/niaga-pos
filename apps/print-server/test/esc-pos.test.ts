import { EscPosBuilder, COMMANDS } from '../src/printer/esc-pos';
import { formatThermal80, SaleData } from '../src/formatters/thermal-80';
import { formatThermal58 } from '../src/formatters/thermal-58';
import { openDrawerCommand } from '../src/hardware/cash-drawer';
import { cutCommand } from '../src/hardware/auto-cutter';
import { printBarcodeCommand } from '../src/hardware/barcode';

describe('ESC/POS Builder', () => {
  it('should initialize printer', () => {
    const result = new EscPosBuilder().init().build();
    expect(result).toContain(COMMANDS.INIT);
  });

  it('should set bold text', () => {
    const result = new EscPosBuilder()
      .bold(true)
      .text('Hello')
      .bold(false)
      .build();
    expect(result).toContain(COMMANDS.BOLD_ON);
    expect(result).toContain('Hello');
    expect(result).toContain(COMMANDS.BOLD_OFF);
  });

  it('should center align text', () => {
    const result = new EscPosBuilder().align('center').text('Test').build();
    expect(result).toContain(COMMANDS.ALIGN_CENTER);
  });

  it('should right align text', () => {
    const result = new EscPosBuilder().align('right').text('Right').build();
    expect(result).toContain(COMMANDS.ALIGN_RIGHT);
  });

  it('should format two-column text', () => {
    const result = new EscPosBuilder().twoColumn('Left', 'Right', 20).build();
    expect(result).toContain('Left');
    expect(result).toContain('Right');
    // Total line length should be 20 + newline
    const line = result.split('\n')[0];
    expect(line.length).toBe(20);
  });

  it('should add separator line', () => {
    const result = new EscPosBuilder().separator('=', 40).build();
    expect(result).toContain('='.repeat(40));
  });

  it('should add cut command', () => {
    const result = new EscPosBuilder().cut().build();
    expect(result).toContain(COMMANDS.CUT);
  });

  it('should add multiple newlines', () => {
    const result = new EscPosBuilder().newLine(3).build();
    const count = result.split(COMMANDS.LINE_FEED).length - 1;
    expect(count).toBe(3);
  });

  it('should chain methods fluently', () => {
    const result = new EscPosBuilder()
      .init()
      .align('center')
      .bold(true)
      .text('Title')
      .bold(false)
      .newLine()
      .separator('-', 20)
      .align('left')
      .twoColumn('A', 'B', 20)
      .cut()
      .build();
    expect(result).toContain(COMMANDS.INIT);
    expect(result).toContain('Title');
    expect(result).toContain(COMMANDS.CUT);
  });

  it('should open cash drawer', () => {
    const result = new EscPosBuilder().openDrawer().build();
    expect(result).toBe(COMMANDS.DRAWER_PULSE);
  });

  it('should set wide mode', () => {
    const result = new EscPosBuilder().wide(true).text('Wide').wide(false).build();
    expect(result).toContain(COMMANDS.WIDE_ON);
    expect(result).toContain(COMMANDS.WIDE_OFF);
  });
});

describe('Thermal 80mm Formatter', () => {
  const sampleData: SaleData = {
    companyName: 'TOKO SEJAHTERA',
    companyAddress: 'Jl. Raya No. 123',
    invoiceNumber: 'INV-2026-001',
    saleDate: '2026-02-12',
    operator: 'Admin',
    salesman: 'Budi',
    customerName: 'Toko Makmur',
    customerAddress: 'Jl. Merdeka 45',
    items: [
      {
        name: 'Indomie Goreng',
        qty: 10,
        unit: 'PCS',
        price: 3500,
        discount: 0,
        subtotal: 35000,
      },
      {
        name: 'Aqua 600ml',
        qty: 24,
        unit: 'BTL',
        price: 2000,
        discount: 5,
        subtotal: 45600,
      },
    ],
    subtotal: 80600,
    discount: 0,
    tax: 0,
    total: 80600,
    paid: 100000,
    change: 19400,
    paymentType: 'Tunai',
    footerNote1: 'Barang yang sudah dibeli tidak bisa dikembalikan',
    footerNote2: 'Cek barang sebelum meninggalkan toko',
  };

  it('should format a complete receipt', () => {
    const result = formatThermal80(sampleData);
    expect(result).toContain('TOKO SEJAHTERA');
    expect(result).toContain('INV-2026-001');
    expect(result).toContain('Admin');
    expect(result).toContain('Indomie Goreng');
    expect(result).toContain('Terima kasih');
  });

  it('should include customer name and address', () => {
    const result = formatThermal80(sampleData);
    expect(result).toContain('Toko Makmur');
    expect(result).toContain('Jl. Merdeka 45');
  });

  it('should include footer notes', () => {
    const result = formatThermal80(sampleData);
    expect(result).toContain('Barang yang sudah dibeli');
    expect(result).toContain('Cek barang sebelum');
  });

  it('should include salesman', () => {
    const result = formatThermal80(sampleData);
    expect(result).toContain('Budi');
  });

  it('should show point balance when provided', () => {
    const result = formatThermal80({ ...sampleData, pointBalance: 150 });
    expect(result).toContain('Saldo Poin');
    expect(result).toContain('150');
  });

  it('should include notes when provided', () => {
    const result = formatThermal80({ ...sampleData, notes: 'Kirim besok' });
    expect(result).toContain('Kirim besok');
  });

  it('should show discount when > 0', () => {
    const result = formatThermal80({ ...sampleData, discount: 5000 });
    expect(result).toContain('Diskon');
  });

  it('should show PPN when > 0', () => {
    const result = formatThermal80({ ...sampleData, tax: 8866 });
    expect(result).toContain('PPN');
  });

  it('should include init and cut commands', () => {
    const result = formatThermal80(sampleData);
    expect(result).toContain(COMMANDS.INIT);
    expect(result).toContain(COMMANDS.CUT);
  });
});

describe('Thermal 58mm Formatter', () => {
  const sampleData: SaleData = {
    companyName: 'TOKO MINI',
    invoiceNumber: 'INV-001',
    saleDate: '2026-02-12',
    operator: 'Kasir1',
    items: [
      { name: 'Buku Tulis', qty: 5, unit: 'PCS', price: 3000, discount: 0, subtotal: 15000 },
    ],
    subtotal: 15000,
    discount: 0,
    tax: 0,
    total: 15000,
    paid: 20000,
    change: 5000,
    paymentType: 'Tunai',
  };

  it('should format a receipt with 32-char width', () => {
    const result = formatThermal58(sampleData);
    expect(result).toContain('TOKO MINI');
    expect(result).toContain('INV-001');
    expect(result).toContain('Buku Tulis');
    expect(result).toContain('Terima kasih');
  });

  it('should include init and cut commands', () => {
    const result = formatThermal58(sampleData);
    expect(result).toContain(COMMANDS.INIT);
    expect(result).toContain(COMMANDS.CUT);
  });
});

describe('Hardware Commands', () => {
  it('should generate cash drawer command', () => {
    const cmd = openDrawerCommand();
    expect(cmd).toBe(COMMANDS.DRAWER_PULSE);
  });

  it('should generate partial cut command by default', () => {
    const cmd = cutCommand();
    expect(cmd).toBe(COMMANDS.PARTIAL_CUT);
  });

  it('should generate full cut command', () => {
    const cmd = cutCommand(false);
    expect(cmd).toBe(COMMANDS.CUT);
  });

  it('should generate code128 barcode command', () => {
    const cmd = printBarcodeCommand('1234567890', 'code128');
    expect(cmd.length).toBeGreaterThan(0);
    expect(cmd).toContain('1234567890');
  });

  it('should generate code39 barcode command', () => {
    const cmd = printBarcodeCommand('ABC123', 'code39');
    expect(cmd.length).toBeGreaterThan(0);
    expect(cmd).toContain('ABC123');
    // code39 uses NUL terminator
    expect(cmd).toContain('\x00');
  });

  it('should generate ean13 barcode command', () => {
    const cmd = printBarcodeCommand('4901234567890', 'ean13');
    expect(cmd).toContain('4901234567890');
  });
});
