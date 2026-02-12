import { WebSocketServer, WebSocket } from 'ws';

interface PrintMessage {
  type:
    | 'print'
    | 'open-drawer'
    | 'cut-paper'
    | 'print-barcode'
    | 'configure'
    | 'status';
  format?: 'thermal-80' | 'thermal-58' | 'dot-matrix' | 'a4';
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

function handleMessage(ws: WebSocket, msg: PrintMessage) {
  switch (msg.type) {
    case 'print': {
      // In production, this would send the formatted data to the actual printer
      // For now, log it and send success
      const jobId = `JOB-${Date.now()}`;
      console.log(`[PrintServer] Print job ${jobId} — format: ${msg.format}`);
      ws.send(JSON.stringify({ type: 'print-complete', jobId }));
      break;
    }
    case 'open-drawer': {
      console.log('[PrintServer] Opening cash drawer');
      ws.send(
        JSON.stringify({
          type: 'print-complete',
          jobId: `DRAWER-${Date.now()}`,
        }),
      );
      break;
    }
    case 'cut-paper': {
      console.log('[PrintServer] Cutting paper');
      ws.send(
        JSON.stringify({ type: 'print-complete', jobId: `CUT-${Date.now()}` }),
      );
      break;
    }
    case 'print-barcode': {
      console.log(
        `[PrintServer] Printing barcode: ${msg.code} (${msg.barcodeType})`,
      );
      ws.send(
        JSON.stringify({ type: 'print-complete', jobId: `BC-${Date.now()}` }),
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
