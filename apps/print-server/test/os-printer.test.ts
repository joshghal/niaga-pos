import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';

// Mock child_process before importing os-printer
const mockSpawn = jest.fn();
const mockExecFile = jest.fn();

jest.mock('child_process', () => ({
  spawn: mockSpawn,
  execFile: mockExecFile,
}));

jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  writeFileSync: jest.fn(),
  unlinkSync: jest.fn(),
}));

import { sendRaw, sendText, listPrinters } from '../src/printer/os-printer';

function createMockChild(exitCode: number, stderrData = '') {
  const stderrCallbacks: Array<(chunk: Buffer) => void> = [];
  const closeCallbacks: Array<(code: number | null) => void> = [];
  const errorCallbacks: Array<(err: Error) => void> = [];

  const child = {
    stderr: {
      on: jest.fn((event: string, cb: any) => {
        if (event === 'data') stderrCallbacks.push(cb);
      }),
    },
    on: jest.fn((event: string, cb: any) => {
      if (event === 'close') closeCallbacks.push(cb);
      if (event === 'error') errorCallbacks.push(cb);
    }),
    kill: jest.fn(),
  };

  // Simulate async close
  process.nextTick(() => {
    if (stderrData) {
      stderrCallbacks.forEach((cb) => cb(Buffer.from(stderrData)));
    }
    closeCallbacks.forEach((cb) => cb(exitCode));
  });

  return child;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('sendRaw', () => {
  it('should write latin1 temp file and spawn lp on POSIX', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const result = await sendRaw('TestPrinter', '\x1b@Hello\x1d\x56\x00');

    expect(result).toBe(true);
    expect(fs.writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining('/tmp/kompres-print-'),
      expect.any(Buffer),
    );
    expect(mockSpawn).toHaveBeenCalledWith(
      'lp',
      ['-o', 'raw', '-d', 'TestPrinter', expect.stringContaining('.bin')],
      expect.any(Object),
    );
    expect(fs.unlinkSync).toHaveBeenCalled();
  });

  it('should spawn powershell with raw-print.ps1 on Windows', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');
    jest.spyOn(os, 'tmpdir').mockReturnValue('C:\\Temp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const result = await sendRaw('EPSON TM-T82', '\x1b@Test');

    expect(result).toBe(true);
    expect(mockSpawn).toHaveBeenCalledWith(
      'powershell',
      expect.arrayContaining([
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        expect.stringContaining('raw-print.ps1'),
        '-PrinterName',
        'EPSON TM-T82',
        '-FilePath',
        expect.stringContaining('.bin'),
      ]),
      expect.any(Object),
    );
  });

  it('should return false on spawn failure', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(1, 'printer not found');
    mockSpawn.mockReturnValue(child);

    const result = await sendRaw('BadPrinter', 'data');

    expect(result).toBe(false);
  });

  it('should clean up temp file even on error', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(1);
    mockSpawn.mockReturnValue(child);

    await sendRaw('TestPrinter', 'data');

    expect(fs.unlinkSync).toHaveBeenCalled();
  });

  it('should reject invalid printer names', async () => {
    const result = await sendRaw('"; rm -rf /', 'data');
    expect(result).toBe(false);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it('should write buffer as latin1 encoding', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    await sendRaw('TestPrinter', '\x1b@\xc0\xff');

    const writtenBuf = (fs.writeFileSync as jest.Mock).mock.calls[0][1] as Buffer;
    expect(writtenBuf[0]).toBe(0x1b); // ESC
    expect(writtenBuf[1]).toBe(0x40); // @
    expect(writtenBuf[2]).toBe(0xc0);
    expect(writtenBuf[3]).toBe(0xff);
  });
});

describe('sendText', () => {
  it('should write utf8 temp file and spawn lp on POSIX', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const result = await sendText('A4Printer', 'Invoice #123\nTotal: Rp 100.000');

    expect(result).toBe(true);
    expect(mockSpawn).toHaveBeenCalledWith(
      'lp',
      ['-d', 'A4Printer', expect.stringContaining('.txt')],
      expect.any(Object),
    );
  });

  it('should spawn powershell Out-Printer on Windows', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');
    jest.spyOn(os, 'tmpdir').mockReturnValue('C:\\Temp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const result = await sendText('HP LaserJet', 'Invoice text');

    expect(result).toBe(true);
    expect(mockSpawn).toHaveBeenCalledWith(
      'powershell',
      expect.arrayContaining([
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        expect.stringContaining('Out-Printer'),
      ]),
      expect.any(Object),
    );
  });

  it('should return false on failure', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(1, 'error');
    mockSpawn.mockReturnValue(child);

    const result = await sendText('BadPrinter', 'text');

    expect(result).toBe(false);
  });

  it('should clean up temp file after completion', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    await sendText('TestPrinter', 'hello');

    expect(fs.unlinkSync).toHaveBeenCalled();
  });
});

describe('listPrinters', () => {
  it('should parse WMIC CSV output on Windows', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');

    const wmicOutput =
      '\uFEFF\nNode,Default,Name,PortName\nPC,FALSE,EPSON TM-T82,USB001\nPC,TRUE,HP LaserJet,LPT1:\n';
    mockExecFile.mockImplementation(
      (_cmd: string, _args: string[], _opts: any, cb: any) => {
        cb(null, wmicOutput, '');
      },
    );

    const printers = await listPrinters();

    expect(printers).toHaveLength(2);
    expect(printers[0]).toEqual({
      name: 'EPSON TM-T82',
      portName: 'USB001',
      isDefault: false,
    });
    expect(printers[1]).toEqual({
      name: 'HP LaserJet',
      portName: 'LPT1:',
      isDefault: true,
    });
  });

  it('should handle WMIC with BOM correctly', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');

    const wmicOutput = '\uFEFFNode,Default,Name,PortName\nPC,FALSE,TestPrinter,USB001\n';
    mockExecFile.mockImplementation(
      (_cmd: string, _args: string[], _opts: any, cb: any) => {
        cb(null, wmicOutput, '');
      },
    );

    const printers = await listPrinters();

    expect(printers).toHaveLength(1);
    expect(printers[0].name).toBe('TestPrinter');
  });

  it('should parse lpstat output on POSIX', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');

    let callCount = 0;
    mockExecFile.mockImplementation(
      (_cmd: string, args: string[], _opts: any, cb: any) => {
        if (args[0] === '-a') {
          cb(
            null,
            'EPSON_TM accepting requests since Mon Jan 01\nHP_LaserJet accepting requests since Mon Jan 01\n',
            '',
          );
        } else if (args[0] === '-d') {
          cb(null, 'system default destination: EPSON_TM', '');
        }
      },
    );

    const printers = await listPrinters();

    expect(printers).toHaveLength(2);
    expect(printers[0]).toEqual({
      name: 'EPSON_TM',
      portName: '',
      isDefault: true,
    });
    expect(printers[1]).toEqual({
      name: 'HP_LaserJet',
      portName: '',
      isDefault: false,
    });
  });

  it('should return empty array on error', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');

    mockExecFile.mockImplementation(
      (_cmd: string, _args: string[], _opts: any, cb: any) => {
        cb(new Error('wmic not found'));
      },
    );

    const printers = await listPrinters();

    expect(printers).toEqual([]);
  });

  it('should return empty array when no printers found', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');

    mockExecFile.mockImplementation(
      (_cmd: string, _args: string[], _opts: any, cb: any) => {
        cb(null, '', '');
      },
    );

    const printers = await listPrinters();

    expect(printers).toEqual([]);
  });
});

describe('PrinterManager routing', () => {
  // Reset module registry for each test to get fresh config
  beforeEach(() => {
    jest.resetModules();
  });

  it('should route driver:// port to sendRaw for thermal formats', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    // Mock config to return driver:// port
    jest.doMock('../src/config/settings', () => ({
      getConfig: () => ({
        apiUrl: 'http://localhost:3001/api',
        printerName: 'default',
        printerPort: 'driver://EPSON TM-T82',
        defaultFormat: 'thermal-80',
        transport: 'auto',
      }),
    }));

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const { PrinterManager } = require('../src/printer/printer-manager');
    const pm = new PrinterManager();
    const result = await pm.sendToPrinter('\x1b@Receipt', 'thermal-80');

    expect(result).toBe(true);
    // Should have used spawn (lp or powershell) not TCP/device
    expect(mockSpawn).toHaveBeenCalled();
  });

  it('should route transport=driver to sendText for A4 format', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    jest.doMock('../src/config/settings', () => ({
      getConfig: () => ({
        apiUrl: 'http://localhost:3001/api',
        printerName: 'HP LaserJet',
        printerPort: 'USB001',
        defaultFormat: 'a4',
        transport: 'driver',
      }),
    }));

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const { PrinterManager } = require('../src/printer/printer-manager');
    const pm = new PrinterManager();
    const result = await pm.sendToPrinter('Invoice text', 'a4');

    expect(result).toBe(true);
    expect(mockSpawn).toHaveBeenCalledWith(
      'lp',
      ['-d', 'HP LaserJet', expect.stringContaining('.txt')],
      expect.any(Object),
    );
  });

  it('should use msg.printer over config when provided', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');
    jest.spyOn(os, 'tmpdir').mockReturnValue('/tmp');

    jest.doMock('../src/config/settings', () => ({
      getConfig: () => ({
        apiUrl: 'http://localhost:3001/api',
        printerName: 'default',
        printerPort: 'driver://DefaultPrinter',
        defaultFormat: 'thermal-80',
        transport: 'auto',
      }),
    }));

    const child = createMockChild(0);
    mockSpawn.mockReturnValue(child);

    const { PrinterManager } = require('../src/printer/printer-manager');
    const pm = new PrinterManager();
    const result = await pm.sendToPrinter('\x1b@data', 'thermal-80', 'OverridePrinter');

    expect(result).toBe(true);
    expect(mockSpawn).toHaveBeenCalledWith(
      'lp',
      expect.arrayContaining(['OverridePrinter']),
      expect.any(Object),
    );
  });

  it('should call listPrinters via discoverPrinters', async () => {
    jest.spyOn(os, 'platform').mockReturnValue('linux');

    mockExecFile.mockImplementation(
      (_cmd: string, args: string[], _opts: any, cb: any) => {
        if (args[0] === '-a') {
          cb(null, 'Printer1 accepting requests\n', '');
        } else if (args[0] === '-d') {
          cb(null, 'system default destination: Printer1', '');
        }
      },
    );

    jest.doMock('../src/config/settings', () => ({
      getConfig: () => ({
        apiUrl: 'http://localhost:3001/api',
        printerName: 'default',
        printerPort: 'USB001',
        defaultFormat: 'thermal-80',
        transport: 'auto',
      }),
    }));

    const { PrinterManager } = require('../src/printer/printer-manager');
    const pm = new PrinterManager();
    const printers = await pm.discoverPrinters();

    expect(printers).toHaveLength(1);
    expect(printers[0].name).toBe('Printer1');
    expect(printers[0].isDefault).toBe(true);
  });
});
