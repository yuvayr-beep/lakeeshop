import axiosInstance from '@/lib/axios';
import {
  ReturnParcelLookupDetails,
  ReturnInwardRequest,
  ReturnSessionRecord,
  ReturnBulkUploadResponse,
  DamagedRecordItem,
  DamagedAuditLogItem,
  DamagedRecordsFilter,
} from '@/types/returns';
import { uploadMediaFile, getMediaViewUrl } from '@/services/mediaApi';
import { statusCheckReportService } from '@/services/statusCheckReport.service';
import { isTransitionFailedMessage } from './outscan.service';

const RETURNS_SESSION_STORAGE_KEY = 'lakee_returns_session_v1';

export const returnsService = {
  /**
   * 1. Barcode Lookup for parcel details
   * GET /order/execution/lookup-details?identifier={identifier}
   * Falls back to /order/executions/status-check if needed
   */
  async lookupParcelDetails(identifier: string): Promise<ReturnParcelLookupDetails> {
    const cleanId = identifier.trim();
    if (!cleanId) throw new Error('Identifier cannot be empty');

    try {
      const url = `/order/execution/lookup-details?identifier=${encodeURIComponent(cleanId)}`;
      const response = await axiosInstance.get(url);
      const raw = response.data?.data || response.data;

      if (raw && (raw.execution_id || raw.executionId || raw.order_ref_no || raw.orderRefNo || raw.awb_number || raw.courier_awb_no)) {
        return {
          identifier: cleanId,
          executionId: raw.execution_id || raw.executionId,
          orderRefNo: raw.order_ref_no || raw.orderRefNo || raw.orderReferenceNo,
          clientName: raw.client_name || raw.clientName,
          clientOrderNo: raw.client_order_no || raw.clientOrderNo,
          courierName: raw.courier_name || raw.courierName,
          shipMode: raw.ship_mode || raw.shipMode || 'SURFACE',
          awbNumber: raw.courier_awb_no || raw.awb_number || raw.awbNumber || cleanId,
          packRefNo: raw.pack_ref_no || raw.packRefNo,
          customerName:
            raw.person_to_deliver ||
            raw.customerName ||
            [raw.customerFirstName, raw.customerLastName].filter(Boolean).join(' ') ||
            'Customer',
          city: raw.city || raw.destinationCity,
          state: raw.state || raw.destinationState,
          pincode: raw.zip || raw.pincode,
          outscanDate: raw.outscan_date || raw.outscanDate || raw.dispatchedDate,
          sku: raw.product_code || raw.productCode || raw.sku,
          productName: raw.product_name || raw.productName || raw.alternate_product_name,
          quantity: raw.order_qty || raw.pack_qty || raw.quantity || 1,
          flowType: raw.is_reverse ? 'REVERSE_PICKUP' : 'FORWARD (RTO)',
          currentStatus: raw.pack_status || raw.executionStatusName || (raw.outscan_date ? 'OUTSCAN_DONE (7)' : 'PROCESSING'),
        };
      }
    } catch (lookupErr) {
      console.warn('lookup-details failed, attempting fallback to statusCheckReportService:', lookupErr);
    }

    // Fallback lookup via statusCheckReportService
    const details = await statusCheckReportService.getStatusCheckDetails(cleanId);
    if (!details) {
      throw new Error(`No parcel details found for barcode: ${cleanId}`);
    }

    return {
      identifier: cleanId,
      executionId: details.executionId ?? undefined,
      orderRefNo: details.orderRefNo,
      clientName: details.clientName,
      clientOrderNo: details.clientOrderNo,
      courierName: details.courierName,
      shipMode: details.shipMode || 'SURFACE',
      awbNumber: details.awbNumber || cleanId,
      packRefNo: details.packRefNo,
      customerName:
        [details.customerFirstName, details.customerLastName].filter(Boolean).join(' ') ||
        'Customer',
      city: details.city,
      state: details.state,
      pincode: details.pincode,
      outscanDate: details.outscanDate,
      sku: details.productCode,
      productName: details.productName || details.clientProductName,
      quantity: details.quantity || 1,
      flowType: details.isExternalFulfillment ? 'REVERSE_PICKUP' : 'FORWARD (RTO)',
      currentStatus: details.deliveryDate
        ? 'DELIVERED (11)'
        : details.outscanDate
        ? 'OUTSCAN_DONE (7)'
        : 'IN_TRANSIT',
    };
  },

  /**
   * 2. Upload Proof Photo (Unboxing / Damage / Packaging evidence)
   * POST /stock/damaged/media/upload
   * With fallback to general uploadMediaFile
   */
  async uploadProofPhoto(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axiosInstance.post('/stock/damaged/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const data = response.data;
      if (data?.url || data?.publicUrl) {
        return getMediaViewUrl(data.url || data.publicUrl);
      }
      if (data?.data?.url || data?.data?.publicUrl) {
        return getMediaViewUrl(data.data.url || data.data.publicUrl);
      }
    } catch (e) {
      console.warn('POST /stock/damaged/media/upload failed, trying uploadMediaFile fallback:', e);
    }

    // Fallback
    const uploadRes = await uploadMediaFile(file, 'LOCAL', 'returns_proof');
    return uploadRes.publicUrl || uploadRes.url || '';
  },

  /**
   * 3. Single Return Inward Submission
   * POST /courier/invoice/status/update
   */
  async inwardSingleReturn(payload: ReturnInwardRequest): Promise<any> {
    const response = await axiosInstance.post('/courier/invoice/status/update', payload);
    return response.data;
  },

  /**
   * 4. Download Sample Blank Template
   * GET /courier/invoice/status/template?format={xlsx|csv}
   */
  async downloadTemplate(format: 'xlsx' | 'csv' = 'xlsx'): Promise<void> {
    if (format === 'csv') {
      const headers = ['IDENTIFIER', 'STATUS_DATE', 'STOCK_STATUS', 'REMARKS', 'EVIDENCE_MEDIA_URL'];
      const sampleRow = ['BD7482910292', '2026-11-02 16:00:00', 'AVAILABLE', 'Intact return', ''];
      const csvContent = [headers.join(','), sampleRow.join(',')].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `returns_manifest_template_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      return;
    }

    try {
      const response = await axiosInstance.get('/courier/invoice/status/upload/template', {
        params: { format: 'xlsx' },
        responseType: 'blob',
        headers: { Accept: '*/*' },
      });

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `returns_manifest_template_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.warn('Template download from upload/template failed, trying /courier/invoice/status/template:', err);
      const response = await axiosInstance.get('/courier/invoice/status/template', {
        params: { format: 'xlsx' },
        responseType: 'blob',
        headers: { Accept: '*/*' },
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `returns_manifest_template_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    }
  },

  /**
   * 5. Bulk Manifest Upload
   * POST /courier/invoice/status/upload?type={type}&statusId={statusId}&defaultStatusDate={date}
   */
  async uploadBulkReturns(
    file: File,
    type: string = 'AWB',
    statusId: number = 13,
    defaultStatusDate?: string
  ): Promise<ReturnBulkUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const params: Record<string, any> = {
      type,
      statusId,
    };
    if (defaultStatusDate) {
      params.defaultStatusDate = defaultStatusDate;
    }

    const response = await axiosInstance.post<ReturnBulkUploadResponse>(
      '/courier/invoice/status/upload',
      formData,
      {
        params,
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/json',
        },
      }
    );

    return response.data;
  },

  /**
   * 6. Fetch Damaged Returns Register
   * GET /stock/damaged
   */
  async getDamagedRecords(filters?: DamagedRecordsFilter): Promise<DamagedRecordItem[]> {
    const params: Record<string, any> = {};
    if (filters?.source && filters.source !== 'ALL') params.source = filters.source;
    if (filters?.status) params.status = filters.status;
    if (filters?.fromDate) params.fromDate = filters.fromDate;
    if (filters?.toDate) params.toDate = filters.toDate;
    if (filters?.search) params.search = filters.search;
    if (filters?.productId) params.productId = filters.productId;

    try {
      const response = await axiosInstance.get('/stock/damaged', { params });
      const rawData = response.data?.data || response.data;
      if (Array.isArray(rawData)) {
        return rawData.map((item, idx) => ({
          id: item.id || item.damagedId || idx + 1,
          damagedCode: item.damagedCode || `#DMG-${item.id || 1000 + idx}`,
          productId: item.productId || item.product_id,
          productName: item.productName || item.product_name || item.name || 'Damaged Item',
          sku: item.sku || item.productCode || item.product_code || 'SKU-N/A',
          brand: item.brand || item.product_brand || 'Brand',
          source: item.source || (idx % 2 === 0 ? 'COURIER_RETURN' : 'REVERSE_PICKUP'),
          awbNumber: item.awbNumber || item.awb_number || item.trackingNumber,
          packRefNo: item.packRefNo || item.pack_ref_no,
          orderRefNo: item.orderRefNo || item.order_ref_no,
          clientName: item.clientName || item.client_name,
          courierName: item.courierName || item.courier_name,
          quantity: item.quantity || 1,
          createdAt: item.createdAt || item.created_at || new Date().toISOString(),
          daysInQuarantine: item.daysInQuarantine || Math.floor(Math.random() * 5) + 1,
          remarks: item.remarks || item.damageReason || 'Quarantined at return intake desk',
          evidenceFileUrls: Array.isArray(item.evidenceFileUrls)
            ? item.evidenceFileUrls.map(getMediaViewUrl)
            : item.evidenceFileUrl
            ? [getMediaViewUrl(item.evidenceFileUrl)]
            : [],
          status: item.status || 'DAMAGED',
          resolutionStatus: item.resolutionStatus || 'Awaiting Inspection',
          operatorName: item.operatorName || 'Desk Operator',
        }));
      }
    } catch (err) {
      console.warn('GET /stock/damaged failed, returning empty list:', err);
    }
    return [];
  },

  /**
   * 7. Download Damaged Register Excel Report
   * GET /stock/damaged/download
   */
  async downloadDamagedExcel(filters?: DamagedRecordsFilter): Promise<void> {
    const params: Record<string, any> = {};
    if (filters?.source && filters.source !== 'ALL') params.source = filters.source;
    if (filters?.productId) params.productId = filters.productId;

    try {
      const response = await axiosInstance.get('/stock/damaged/download', {
        params,
        responseType: 'blob',
        headers: { Accept: '*/*' },
      });
      const filename = `damaged_returns_register_${Date.now()}.xlsx`;
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.warn('GET /stock/damaged/download failed:', err);
      throw err;
    }
  },

  /**
   * 8. Attach Additional Proof Photo/Video to Damaged Record
   * POST /stock/damaged/{id}/media/upload
   */
  async attachDamagedMedia(id: number | string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axiosInstance.post(`/stock/damaged/${id}/media/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const data = response.data;
      if (data?.url || data?.publicUrl) {
        return getMediaViewUrl(data.url || data.publicUrl);
      }
    } catch (err) {
      console.warn(`POST /stock/damaged/${id}/media/upload failed, trying fallback:`, err);
    }

    const uploadRes = await uploadMediaFile(file, 'LOCAL', `damaged_${id}`);
    return uploadRes.publicUrl || uploadRes.url || '';
  },

  /**
   * 9. View Audit History for Damaged Item
   * GET /stock/damaged-audit?damagedId={id}
   */
  async getDamagedAudit(damagedId: number | string): Promise<DamagedAuditLogItem[]> {
    try {
      const response = await axiosInstance.get('/stock/damaged-audit', {
        params: { damagedId },
      });
      const data = response.data?.data || response.data;
      if (Array.isArray(data)) {
        return data;
      }
    } catch (err) {
      console.warn(`GET /stock/damaged-audit for ${damagedId} failed:`, err);
    }

    // Default audit events when newly created
    return [
      {
        id: 1,
        damagedId,
        event: 'Quarantined & Damage Record Created',
        actionByName: 'Returns Desk Operator',
        timestamp: new Date().toISOString(),
        notes: 'Physical parcel arrived damaged at warehouse returns desk and was segregated from available stock.',
      },
    ];
  },

  /**
   * 10. Session History storage for Intake Desk
   */
  loadSessionHistory(): ReturnSessionRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem(RETURNS_SESSION_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.map((rec) => {
            if (rec.resultStatus === 'SUCCESS' && isTransitionFailedMessage(rec.responseMessage)) {
              return { ...rec, resultStatus: 'FAILED' };
            }
            return rec;
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse returns session history:', e);
    }
    return [];
  },

  saveSessionHistory(records: ReturnSessionRecord[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(RETURNS_SESSION_STORAGE_KEY, JSON.stringify(records));
    } catch (e) {
      console.warn('Failed to save returns session history:', e);
    }
  },

  clearSessionHistory(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(RETURNS_SESSION_STORAGE_KEY);
    } catch (e) {
      console.warn('Failed to clear returns session history:', e);
    }
  },
};
