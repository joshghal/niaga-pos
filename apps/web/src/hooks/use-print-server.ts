import { useState, useEffect, useRef, useCallback } from 'react';

export interface PrinterInfo {
  name: string;
  portName: string;
  isDefault: boolean;
}

interface PrintServerStatus {
  connected: boolean;
  printer: string;
}

interface PrintServerHook {
  status: PrintServerStatus;
  isConnected: boolean;
  printers: PrinterInfo[];
  print: (format: string, data: any, printer?: string) => void;
  openDrawer: () => void;
  cutPaper: () => void;
  printBarcode: (code: string, type?: string) => void;
  configure: (printer: string, port?: string) => void;
  listPrinters: () => void;
}

const PRINT_SERVER_URL =
  process.env.NEXT_PUBLIC_PRINT_SERVER_URL || 'ws://localhost:9100';

export function usePrintServer(): PrintServerHook {
  const [status, setStatus] = useState<PrintServerStatus>({
    connected: false,
    printer: '',
  });
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(PRINT_SERVER_URL);

      ws.onopen = () => {
        console.log('[PrintServer] Connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'status') {
            setStatus({ connected: msg.connected, printer: msg.printer });
          } else if (msg.type === 'printers-list') {
            setPrinters(msg.printers || []);
          } else if (msg.type === 'error') {
            console.error('[PrintServer] Error:', msg.message);
          } else if (msg.type === 'print-complete') {
            console.log('[PrintServer] Job complete:', msg.jobId);
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onclose = () => {
        setStatus({ connected: false, printer: '' });
        // Auto-reconnect after 5 seconds
        reconnectTimer.current = setTimeout(connect, 5000);
      };

      ws.onerror = () => {
        ws.close();
      };

      wsRef.current = ws;
    } catch {
      // WebSocket not available (e.g., SSR)
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((msg: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  return {
    status,
    isConnected: status.connected,
    printers,
    print: (format, data, printer) =>
      send({ type: 'print', format, data, ...(printer ? { printer } : {}) }),
    openDrawer: () => send({ type: 'open-drawer' }),
    cutPaper: () => send({ type: 'cut-paper' }),
    printBarcode: (code, type = 'code128') =>
      send({ type: 'print-barcode', code, barcodeType: type }),
    configure: (printer, port) =>
      send({ type: 'configure', printer, port }),
    listPrinters: () => send({ type: 'list-printers' }),
  };
}
