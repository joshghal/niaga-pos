import { spawn, execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface PrinterInfo {
  name: string;
  portName: string;
  isDefault: boolean;
}

const VALID_PRINTER_NAME = /^[\w\s\-.()/\\]+$/;

const SPAWN_TIMEOUT = 15_000;

function validatePrinterName(name: string): void {
  if (!VALID_PRINTER_NAME.test(name)) {
    throw new Error(`Invalid printer name: ${name}`);
  }
}

function writeTempFile(data: Buffer, ext: string): string {
  const tmpDir = os.tmpdir();
  const tmpPath = path.join(tmpDir, `kompres-print-${Date.now()}${ext}`);
  fs.writeFileSync(tmpPath, data);
  return tmpPath;
}

function spawnWithTimeout(
  cmd: string,
  args: string[],
  timeout: number,
): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({ code: null, stderr: 'Timeout' });
    }, timeout);

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stderr });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stderr: err.message });
    });
  });
}

/**
 * Send raw ESC/POS bytes to a thermal printer via OS driver.
 * Uses PowerShell + winspool.drv on Windows, `lp -o raw` on POSIX.
 */
export async function sendRaw(
  printerName: string,
  escPosString: string,
): Promise<boolean> {
  validatePrinterName(printerName);
  const buf = Buffer.from(escPosString, 'latin1');
  const tmpPath = writeTempFile(buf, '.bin');

  try {
    const isWin = os.platform() === 'win32';

    if (isWin) {
      const scriptPath = path.resolve(
        __dirname,
        '../../scripts/raw-print.ps1',
      );
      const { code, stderr } = await spawnWithTimeout(
        'powershell',
        [
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptPath,
          '-PrinterName',
          printerName,
          '-FilePath',
          tmpPath,
        ],
        SPAWN_TIMEOUT,
      );
      if (code !== 0) {
        console.error(`[OsPrinter] sendRaw failed: ${stderr}`);
        return false;
      }
    } else {
      const { code, stderr } = await spawnWithTimeout(
        'lp',
        ['-o', 'raw', '-d', printerName, tmpPath],
        SPAWN_TIMEOUT,
      );
      if (code !== 0) {
        console.error(`[OsPrinter] sendRaw failed: ${stderr}`);
        return false;
      }
    }

    return true;
  } catch (err: any) {
    console.error(`[OsPrinter] sendRaw error: ${err.message}`);
    return false;
  } finally {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * Send plain text to an A4/dot-matrix printer via OS driver (GDI).
 * Uses PowerShell Out-Printer on Windows, `lp` on POSIX.
 */
export async function sendText(
  printerName: string,
  plainText: string,
): Promise<boolean> {
  validatePrinterName(printerName);
  const buf = Buffer.from(plainText, 'utf8');
  const tmpPath = writeTempFile(buf, '.txt');

  try {
    const isWin = os.platform() === 'win32';

    if (isWin) {
      const { code, stderr } = await spawnWithTimeout(
        'powershell',
        [
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          `Get-Content -Raw '${tmpPath.replace(/'/g, "''")}' | Out-Printer -Name '${printerName.replace(/'/g, "''")}'`,
        ],
        SPAWN_TIMEOUT,
      );
      if (code !== 0) {
        console.error(`[OsPrinter] sendText failed: ${stderr}`);
        return false;
      }
    } else {
      const { code, stderr } = await spawnWithTimeout(
        'lp',
        ['-d', printerName, tmpPath],
        SPAWN_TIMEOUT,
      );
      if (code !== 0) {
        console.error(`[OsPrinter] sendText failed: ${stderr}`);
        return false;
      }
    }

    return true;
  } catch (err: any) {
    console.error(`[OsPrinter] sendText error: ${err.message}`);
    return false;
  } finally {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * List installed printers via OS.
 * Windows: wmic printer get Name,PortName,Default /format:csv
 * POSIX: lpstat -a + lpstat -d
 */
export async function listPrinters(): Promise<PrinterInfo[]> {
  try {
    const isWin = os.platform() === 'win32';

    if (isWin) {
      return await listPrintersWindows();
    } else {
      return await listPrintersPosix();
    }
  } catch (err: any) {
    console.error(`[OsPrinter] listPrinters error: ${err.message}`);
    return [];
  }
}

function execFileAsync(
  cmd: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 10_000 }, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

async function listPrintersWindows(): Promise<PrinterInfo[]> {
  const { stdout } = await execFileAsync('wmic', [
    'printer',
    'get',
    'Name,PortName,Default',
    '/format:csv',
  ]);

  // WMIC CSV: first line often BOM + blank, then header, then rows
  const lines = stdout
    .replace(/^\uFEFF/, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const header = lines[0].split(',').map((h) => h.toLowerCase());
  const nameIdx = header.indexOf('name');
  const portIdx = header.indexOf('portname');
  const defaultIdx = header.indexOf('default');

  if (nameIdx < 0) return [];

  const printers: PrinterInfo[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length <= nameIdx) continue;
    printers.push({
      name: cols[nameIdx],
      portName: portIdx >= 0 ? cols[portIdx] || '' : '',
      isDefault: defaultIdx >= 0 ? cols[defaultIdx] === 'TRUE' : false,
    });
  }

  return printers;
}

async function listPrintersPosix(): Promise<PrinterInfo[]> {
  const { stdout } = await execFileAsync('lpstat', ['-a']);

  // Find default printer
  let defaultPrinter = '';
  try {
    const { stdout: dOut } = await execFileAsync('lpstat', ['-d']);
    // "system default destination: PrinterName"
    const match = dOut.match(/:\s*(.+)/);
    if (match) defaultPrinter = match[1].trim();
  } catch {
    // no default configured
  }

  // lpstat -a output: "PrinterName accepting requests since ..."
  const printers: PrinterInfo[] = [];
  for (const line of stdout.split('\n')) {
    const parts = line.split(/\s+/);
    if (parts.length > 0 && parts[0]) {
      printers.push({
        name: parts[0],
        portName: '',
        isDefault: parts[0] === defaultPrinter,
      });
    }
  }

  return printers;
}
