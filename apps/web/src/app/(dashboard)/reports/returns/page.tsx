'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReportPage } from '@/components/shared/report-page';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { reportsService, type ReturnReportRow } from '@/services/reports.service';

type TabType = 'sales' | 'purchases';
type GroupByOption = 'customer' | 'product' | 'operator' | 'supplier';

export default function ReturnsReportPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('sales');
  const [salesGroupBy, setSalesGroupBy] = useState<GroupByOption>('customer');

  useHotkeys({
    f7: () => window.print(),
    escape: () => router.back(),
  });
  const [purchaseGroupBy, setPurchaseGroupBy] = useState<GroupByOption>('supplier');

  const columns: ColumnDef<ReturnReportRow>[] = useMemo(() => {
    const isSales = activeTab === 'sales';
    const currentGroupBy = isSales ? salesGroupBy : purchaseGroupBy;

    const labelMap: Record<GroupByOption, string> = {
      customer: 'Pelanggan',
      product: 'Barang',
      operator: 'Operator',
      supplier: 'Supplier',
    };

    return [
      {
        accessorKey: 'label',
        header: labelMap[currentGroupBy] || 'Label',
      },
      {
        accessorKey: 'count',
        header: 'Jumlah Trx',
        cell: ({ row }) => row.original.count.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => 'Rp ' + Number(row.original.total).toLocaleString('id-ID'),
      },
    ];
  }, [activeTab, salesGroupBy, purchaseGroupBy]);

  const fetchFn = useMemo(() => {
    if (activeTab === 'sales') {
      return (params: { from: string; to: string; token: string }) =>
        reportsService.returnsSales({ ...params, groupBy: salesGroupBy });
    } else {
      return (params: { from: string; to: string; token: string }) =>
        reportsService.returnsPurchases({ ...params, groupBy: purchaseGroupBy });
    }
  }, [activeTab, salesGroupBy, purchaseGroupBy]);

  const grandTotalFn = (data: ReturnReportRow[]) => {
    const total = data.reduce((sum, r) => sum + Number(r.total), 0);
    return { 'Total': total };
  };

  const salesFilters = (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Kelompokkan Berdasarkan</Label>
      <RadioGroup value={salesGroupBy} onValueChange={(v) => setSalesGroupBy(v as GroupByOption)} className="flex flex-wrap gap-3">
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="customer" id="sales-customer" />
          <Label htmlFor="sales-customer" className="cursor-pointer text-sm font-normal">
            Per Pelanggan
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="product" id="sales-product" />
          <Label htmlFor="sales-product" className="cursor-pointer text-sm font-normal">
            Per Barang
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="operator" id="sales-operator" />
          <Label htmlFor="sales-operator" className="cursor-pointer text-sm font-normal">
            Per Operator
          </Label>
        </div>
      </RadioGroup>
    </div>
  );

  const purchaseFilters = (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Kelompokkan Berdasarkan</Label>
      <RadioGroup value={purchaseGroupBy} onValueChange={(v) => setPurchaseGroupBy(v as GroupByOption)} className="flex flex-wrap gap-3">
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="supplier" id="purchase-supplier" />
          <Label htmlFor="purchase-supplier" className="cursor-pointer text-sm font-normal">
            Per Supplier
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="product" id="purchase-product" />
          <Label htmlFor="purchase-product" className="cursor-pointer text-sm font-normal">
            Per Barang
          </Label>
        </div>
      </RadioGroup>
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Retur</h1>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)} className="flex flex-col flex-1 min-h-0">
        <TabsList className="w-fit">
          <TabsTrigger value="sales">Retur Penjualan</TabsTrigger>
          <TabsTrigger value="purchases">Retur Pembelian</TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={columns}
            fetchFn={fetchFn}
            filters={salesFilters}
            grandTotal={grandTotalFn}
          />
        </TabsContent>

        <TabsContent value="purchases" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={columns}
            fetchFn={fetchFn}
            filters={purchaseFilters}
            grandTotal={grandTotalFn}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
