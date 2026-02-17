export interface PrintServerConfig {
  apiUrl: string;
  printerName: string;
  printerPort: string;
  defaultFormat: string;
  transport: 'auto' | 'driver' | 'tcp' | 'device';
}

export function getConfig(): PrintServerConfig {
  return {
    apiUrl: process.env.API_URL || 'http://localhost:3001/api',
    printerName: process.env.PRINTER_NAME || 'default',
    printerPort: process.env.PRINTER_PORT || 'USB001',
    defaultFormat: process.env.DEFAULT_FORMAT || 'thermal-80',
    transport: (process.env.PRINT_TRANSPORT as PrintServerConfig['transport']) || 'auto',
  };
}
