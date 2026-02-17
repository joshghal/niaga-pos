import { WebSocketServer, WebSocket } from 'ws';
import { formatThermal80 } from './formatters/thermal-80';
import { formatThermal58 } from './formatters/thermal-58';
import { formatStandard } from './formatters/standard';
import { formatFullA4 } from './formatters/full-a4';
import { formatPurchaseReceipt } from './formatters/purchase-receipt';
import { formatPurchaseInvoice } from './formatters/purchase-invoice';
import { formatReturnReceipt } from './formatters/return-receipt';
import { formatReturnInvoice } from './formatters/return-invoice';
import { formatKwitansiPiutang } from './formatters/kwitansi-piutang';
import { formatDepositReceipt } from './formatters/deposit-receipt';
import { formatPointsReceipt } from './formatters/points-receipt';
import { formatDeliveryNote } from './formatters/delivery-note';
import { formatTransferNote } from './formatters/transfer-note';
import { formatCashierDeposit } from './formatters/cashier-deposit';
import { formatPurchaseOrder } from './formatters/purchase-order';
import { formatCommissionReceipt } from './formatters/commission-receipt';
import { PrinterManager } from './printer/printer-manager';
import { EscPosBuilder } from './printer/esc-pos';

interface PrintMessage {
  type:
    | 'print'
    | 'open-drawer'
    | 'cut-paper'
    | 'print-barcode'
    | 'configure'
    | 'status'
    | 'list-printers';
  format?:
    | 'thermal-80'
    | 'thermal-58'
    | 'dot-matrix'
    | 'a4'
    | 'purchase-receipt'
    | 'purchase-invoice'
    | 'return-receipt'
    | 'return-invoice'
    | 'kwitansi-piutang'
    | 'deposit-receipt'
    | 'points-receipt'
    | 'delivery-note'
    | 'transfer-note'
    | 'cashier-deposit'
    | 'purchase-order'
    | 'commission-receipt';
  data?: any;
  code?: string;
  barcodeType?: string;
  printer?: string;
  port?: string;
}

const PORT = parseInt(process.env.PRINT_SERVER_PORT || '9100', 10);

const wss = new WebSocketServer({ port: PORT });

console.log(`[kOMPRES Print Server] Listening on ws://localhost:${PORT}`);

let connectedPrinter = 'default';

const printerManager = new PrinterManager();

function formatByType(format: string, data: any): string | null {
  switch (format) {
    case 'thermal-80': return formatThermal80(data);
    case 'thermal-58': return formatThermal58(data);
    case 'dot-matrix': return formatStandard(data);
    case 'a4': return formatFullA4(data);
    case 'purchase-receipt': return formatPurchaseReceipt(data);
    case 'purchase-invoice': return formatPurchaseInvoice(data);
    case 'return-receipt': return formatReturnReceipt(data);
    case 'return-invoice': return formatReturnInvoice(data);
    case 'kwitansi-piutang': return formatKwitansiPiutang(data);
    case 'deposit-receipt': return formatDepositReceipt(data);
    case 'points-receipt': return formatPointsReceipt(data);
    case 'delivery-note': return formatDeliveryNote(data);
    case 'transfer-note': return formatTransferNote(data);
    case 'cashier-deposit': return formatCashierDeposit(data);
    case 'purchase-order': return formatPurchaseOrder(data);
    case 'commission-receipt': return formatCommissionReceipt(data);
    default: return null;
  }
}

wss.on('connection', (ws: WebSocket) => {
  console.log('[PrintServer] Client connected');

  // Send initial status
  ws.send(
    JSON.stringify({
      type: 'status',
      connected: true,
      printer: connectedPrinter,
    }),
  );

  ws.on('message', (raw: Buffer) => {
    try {
      const msg: PrintMessage = JSON.parse(raw.toString());
      handleMessage(ws, msg);
    } catch {
      ws.send(
        JSON.stringify({ type: 'error', message: 'Invalid message format' }),
      );
    }
  });

  ws.on('close', () => {
    console.log('[PrintServer] Client disconnected');
  });
});

async function handleMessage(ws: WebSocket, msg: PrintMessage) {
  switch (msg.type) {
    case 'print': {
      const jobId = `JOB-${Date.now()}`;
      const format = msg.format || 'thermal-80';
      const formatted = formatByType(format, msg.data);

      if (!formatted) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: `Unknown format: ${format}`,
          }),
        );
        return;
      }

      console.log(`[PrintServer] Print job ${jobId} — format: ${format}`);
      const success = await printerManager.sendToPrinter(formatted, format, msg.printer);

      ws.send(
        JSON.stringify({
          type: success ? 'print-complete' : 'error',
          jobId,
          ...(success ? {} : { message: 'Failed to send to printer' }),
        }),
      );
      break;
    }
    case 'open-drawer': {
      const jobId = `DRAWER-${Date.now()}`;
      console.log('[PrintServer] Opening cash drawer');
      const cmd = new EscPosBuilder().openDrawer().build();
      const success = await printerManager.sendToPrinter(cmd);
      ws.send(
        JSON.stringify({
          type: success ? 'print-complete' : 'error',
          jobId,
          ...(success ? {} : { message: 'Failed to open drawer' }),
        }),
      );
      break;
    }
    case 'cut-paper': {
      const jobId = `CUT-${Date.now()}`;
      console.log('[PrintServer] Cutting paper');
      const cmd = new EscPosBuilder().cut().build();
      const success = await printerManager.sendToPrinter(cmd);
      ws.send(
        JSON.stringify({
          type: success ? 'print-complete' : 'error',
          jobId,
          ...(success ? {} : { message: 'Failed to cut paper' }),
        }),
      );
      break;
    }
    case 'print-barcode': {
      const jobId = `BC-${Date.now()}`;
      const code = msg.code || '';
      console.log(
        `[PrintServer] Printing barcode: ${code} (${msg.barcodeType})`,
      );
      const cmd = new EscPosBuilder()
        .init()
        .align('center')
        .barcode(code)
        .cut()
        .build();
      const success = await printerManager.sendToPrinter(cmd);
      ws.send(
        JSON.stringify({
          type: success ? 'print-complete' : 'error',
          jobId,
          ...(success ? {} : { message: 'Failed to print barcode' }),
        }),
      );
      break;
    }
    case 'configure': {
      if (msg.printer) connectedPrinter = msg.printer;
      console.log(`[PrintServer] Configured printer: ${connectedPrinter}`);
      ws.send(
        JSON.stringify({
          type: 'status',
          connected: true,
          printer: connectedPrinter,
        }),
      );
      break;
    }
    case 'list-printers': {
      console.log('[PrintServer] Listing printers');
      const printers = await printerManager.discoverPrinters();
      ws.send(
        JSON.stringify({
          type: 'printers-list',
          printers,
        }),
      );
      break;
    }
    default:
      ws.send(
        JSON.stringify({
          type: 'error',
          message: `Unknown message type: ${msg.type}`,
        }),
      );
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[PrintServer] Shutting down...');
  wss.close();
  process.exit(0);
});
