import axiosInstance from '@/lib/axios';
import {
  InvoiceBatchItem,
  InvoiceBatchFilterParams,
} from '@/types/invoicePrint';
import {
  InvoiceListBatchItem,
  InvoiceListBatchFilterParams,
  InvoiceListPreviewDto,
} from '@/types/invoiceList';
import { invoicePrintService } from './invoicePrint.service';
import { invoiceListService } from './invoiceList.service';

export const batchesHistoryService = {
  // 1. List Historical Print Batches
  // GET /courier/invoice/batch/list
  getPrintBatches: async (params?: InvoiceBatchFilterParams): Promise<InvoiceBatchItem[]> => {
    return await invoicePrintService.getInvoiceBatchList(params);
  },

  // 2. Download Batch Packing Slips
  // POST /courier/packing-slip/print/batch/{batchId}
  downloadBatchPackingSlips: async (batchId: number | string): Promise<void> => {
    return await invoicePrintService.printPackingSlipBatch([batchId]);
  },

  // 3. List Invoice List Batches
  // GET /courier/invoice/list/batches
  getInvoiceListBatches: async (
    filters?: InvoiceListBatchFilterParams
  ): Promise<InvoiceListBatchItem[]> => {
    return await invoiceListService.getInvoiceListBatches(filters);
  },

  // 4. View Orders in Batch
  // GET /courier/invoice/list/batch/{batchId}
  getOrdersByBatchId: async (batchId: number): Promise<InvoiceListPreviewDto[]> => {
    return await invoiceListService.getOrdersByBatchId(batchId);
  },

  // 5. Re-download Batch Excel
  // GET /courier/invoice/list/batch/{batchId}/download
  downloadBatchExcel: async (batchId: number, batchNo?: string): Promise<string> => {
    return await invoiceListService.downloadBatchExcel(batchId, batchNo);
  },
};
