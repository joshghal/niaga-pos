import * as net from 'net';
import * as fs from 'fs';
import { getConfig } from '../config/settings';
import { sendRaw, sendText, listPrinters, PrinterInfo } from './os-printer';

const RAW_FORMATS = new Set([
  'thermal-80',
  'thermal-58',
  'purchase-receipt',
  'purchase-invoice',
  'return-receipt',
  'return-invoice',
  'kwitansi-piutang',
  'deposit-receipt',
  'points-receipt',
  'delivery-note',
  'transfer-note',
  'cashier-deposit',
  'purchase-order',
  'commission-receipt',
]);

const TEXT_FORMATS = new Set(['dot-matrix', 'a4']);

export class PrinterManager {
  private config = getConfig();

  async sendToPrinter(
    data: string,
    format?: string,
    printerName?: string,
  ): Promise<boolean> {
    const port = this.config.printerPort;
    const transport = this.config.transport;

    // OS driver route: explicit driver:// prefix or transport=driver
    if (port.startsWith('driver://') || transport === 'driver') {
      const target =
        printerName ||
        (port.startsWith('driver://') ? port.slice('driver://'.length) : this.config.printerName);
      return this.sendOsDriver(target, data, format);
    }

    // TCP printer: tcp://host:port
    if (port.startsWith('tcp://')) {
      return this.sendTcp(port, data);
    }

    // Device path: /dev/usb/lp0, /dev/ttyS0, etc.
    if (port.startsWith('/dev/') || /^COM\d+$/i.test(port)) {
      return this.sendDevice(port, data);
    }

    // Fallback: dev mode console output
    console.log(
      `[PrinterManager] DEV MODE — ${data.length} bytes:\n${data.replace(/[\x00-\x1f]/g, '.')}`,
    );
    return true;
  }

  private async sendOsDriver(
    printerName: string,
    data: string,
    format?: string,
  ): Promise<boolean> {
    if (format && TEXT_FORMATS.has(format)) {
      console.log(
        `[PrinterManager] OS driver TEXT → ${printerName} (${format})`,
      );
      return sendText(printerName, data);
    }

    // Default to raw for thermal/receipt formats
    console.log(
      `[PrinterManager] OS driver RAW → ${printerName} (${format || 'raw'})`,
    );
    return sendRaw(printerName, data);
  }

  private sendTcp(uri: string, data: string): Promise<boolean> {
    return new Promise((resolve) => {
      const url = new URL(uri);
      const host = url.hostname;
      const port = parseInt(url.port || '9100', 10);
      const socket = new net.Socket();
      socket.connect(port, host, () => {
        socket.write(data, () => {
          socket.end();
          resolve(true);
        });
      });
      socket.on('error', (err) => {
        console.error(`[PrinterManager] TCP error: ${err.message}`);
        resolve(false);
      });
      socket.setTimeout(5000, () => {
        socket.destroy();
        resolve(false);
      });
    });
  }

  private sendDevice(path: string, data: string): Promise<boolean> {
    return new Promise((resolve) => {
      const stream = fs.createWriteStream(path);
      stream.write(data, () => {
        stream.end();
        resolve(true);
      });
      stream.on('error', (err) => {
        console.error(`[PrinterManager] Device error: ${err.message}`);
        resolve(false);
      });
    });
  }

  async discoverPrinters(): Promise<PrinterInfo[]> {
    return listPrinters();
  }
}
