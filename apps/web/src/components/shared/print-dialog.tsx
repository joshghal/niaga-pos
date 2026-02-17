'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle, Download, Printer, Wifi, WifiOff,
} from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { usePrintServer } from '@/hooks/use-print-server';

const FORMAT_LABELS: Record<string, string> = {
  'thermal-80': 'Thermal 80mm',
  'thermal-58': 'Thermal 58mm',
  'dot-matrix': 'Dot Matrix',
  'a4': 'A4',
};

const COPIES_OPTIONS = [1, 2, 3, 4, 5];

interface PrintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  defaultFormat?: string;
  data: any;
  onBrowserPrint?: () => void;
  preview?: React.ReactNode;
}

export function PrintDialog({
  open,
  onOpenChange,
  title = 'Cetak',
  defaultFormat = 'thermal-80',
  data,
  onBrowserPrint,
  preview,
}: PrintDialogProps) {
  const { isConnected, printers, print, listPrinters } = usePrintServer();
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [format, setFormat] = useState(defaultFormat);
  const [copies, setCopies] = useState('1');

  // Fetch printers when dialog opens and connected
  useEffect(() => {
    if (open && isConnected) {
      listPrinters();
    }
  }, [open, isConnected, listPrinters]);

  // Auto-select default printer when list updates
  useEffect(() => {
    if (printers.length > 0 && !selectedPrinter) {
      const def = printers.find((p) => p.isDefault);
      setSelectedPrinter(def ? def.name : printers[0].name);
    }
  }, [printers, selectedPrinter]);

  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      setSelectedPrinter('');
      setCopies('1');
    }
  }, [open]);

  const handlePrint = () => {
    const count = parseInt(copies, 10) || 1;
    for (let i = 0; i < count; i++) {
      print(format, data, selectedPrinter || undefined);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>{title}</span>
            {isConnected ? (
              <Badge variant="default" className="gap-1 bg-green-600 text-white">
                <Wifi className="h-3 w-3" />
                Terhubung
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1">
                <WifiOff className="h-3 w-3" />
                Tidak terhubung
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {isConnected ? (
          <>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Printer</Label>
                <Select value={selectedPrinter} onValueChange={setSelectedPrinter}>
                  <SelectTrigger data-testid="printer-select">
                    <SelectValue placeholder="Pilih printer..." />
                  </SelectTrigger>
                  <SelectContent>
                    {printers.map((p) => (
                      <SelectItem key={p.name} value={p.name}>
                        {p.name}{p.isDefault ? ' (Default)' : ''}
                      </SelectItem>
                    ))}
                    {printers.length === 0 && (
                      <SelectItem value="_none" disabled>
                        Tidak ada printer
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Format</Label>
                <Select value={format} onValueChange={setFormat}>
                  <SelectTrigger data-testid="format-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FORMAT_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Jumlah</Label>
                <Select value={copies} onValueChange={setCopies}>
                  <SelectTrigger data-testid="copies-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COPIES_OPTIONS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {preview && (
              <div className="max-h-60 overflow-y-auto border rounded-md p-2">
                {preview}
              </div>
            )}

            <DialogFooter className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Tutup
              </Button>
              <Button onClick={handlePrint}>
                <Printer className="mr-2 h-4 w-4" />
                Cetak
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3 rounded-md border border-yellow-200 bg-yellow-50 p-3 dark:border-yellow-900 dark:bg-yellow-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-yellow-600" />
                <div className="text-sm">
                  <p className="font-medium">Print Server Tidak Terhubung</p>
                  <p className="mt-1 text-muted-foreground">
                    Untuk mencetak langsung ke printer, install Print Server di komputer ini.
                  </p>
                </div>
              </div>

              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>
                  <span className="flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" />
                    Download kOMPRES Print Server
                  </span>
                </li>
                <li>Jalankan installer</li>
                <li>Print Server otomatis aktif</li>
              </ol>
            </div>

            {preview && (
              <div className="max-h-60 overflow-y-auto border rounded-md p-2">
                {preview}
              </div>
            )}

            <DialogFooter className="flex gap-2">
              {onBrowserPrint && (
                <Button variant="outline" onClick={onBrowserPrint}>
                  <Printer className="mr-2 h-4 w-4" />
                  Cetak via Browser
                </Button>
              )}
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Tutup
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
