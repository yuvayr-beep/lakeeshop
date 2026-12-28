import axiosInstance from '@/lib/axios';
import {
  BatchOrderItem,
  BatchUploadResponse,
  BatchSummaryData,
  StagingErrorOrder,
  MasterValidationError,
} from '@/types/batchOrder';
export const batchOrderService = {
  // 1. Upload Batch Order File
  uploadBatch: async (
    clientId: number,
    businessUnitId: number = 6,
    batchType: number = 1,
    file: File,
    templateId?: number | string
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    const queryParams = new URLSearchParams({
      clientId: String(clientId),
      businessUnitId: String(businessUnitId),
      batchType: String(batchType),
    });
    if (templateId) {
      queryParams.append('templateId', String(templateId));
    }
    const url = `/order/batch/upload?${queryParams.toString()}`;
    console.group('%c🚀 [API REQUEST] POST ' + url, 'color: #2563eb; font-weight: bold; font-size: 12px;');
    console.log('URL:', url);
    console.log('Parameters:', { clientId, businessUnitId, batchType, templateId });
    console.log('File Details:', {
      name: file.name,
      size: `${file.size} bytes (${(file.size / 1024).toFixed(2)} KB)`,
      type: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      lastModified: new Date(file.lastModified).toISOString(),
    });
    console.log('FormData:', formData);
    console.groupEnd();
    try {
      const response = await axiosInstance.post(
        url,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      console.group('%c✅ [API RESPONSE] ' + response.status + ' ' + url, 'color: #16a34a; font-weight: bold; font-size: 12px;');
      console.log('Status:', response.status, response.statusText);
      console.log('Response Data:', response.data);
      console.groupEnd();
      return response.data; // { success, message, data: { batchId, batchIds, duplicateBatchId, totalRows, savedRows, failedRows, failures } }
    } catch (error: any) {
      console.group('%c❌ [API ERROR] POST ' + url, 'color: #dc2626; font-weight: bold; font-size: 12px;');
      console.error('Error:', error);
      console.log('Status Code:', error.response?.status);
      console.log('Response Payload:', error.response?.data);
      console.groupEnd();
      throw error;
    }
  },
  // 2. Delete / Abort Batch
  deleteBatch: async (batchId: number) => {
    const response = await axiosInstance.delete(`/order/batch/${batchId}`);
    return response.data;
  },
  // Combine Online Orders by Client
  combineOnlineOrders: async (clientId: number) => {
    const url = `/order/batch/combine-online?clientId=${clientId}`;
    const response = await axiosInstance.post(url, {});
    return response.data;
  },
  // 3. Get Batch List (NDJSON / JSON array)
  getBatchList: async (params?: {
    startDate?: string;
    endDate?: string;
    clientId?: number | string;
    batchStatus?: number | string;
    batchType?: number | string;
    sourceId?: number | string;
  }): Promise<BatchOrderItem[]> => {
    const today = new Date();
    const endDateStr = today.toISOString().split('T')[0];
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 30); // Default to last 1 month
    const startDateStr = pastDate.toISOString().split('T')[0];
    const queryParams: Record<string, any> = {
      startDate: params?.startDate || startDateStr,
      endDate: params?.endDate || endDateStr,
    };
    if (params?.clientId && String(params.clientId) !== 'ALL') {
      queryParams.clientId = params.clientId;
    }
    if (params?.batchStatus !== undefined && String(params.batchStatus) !== 'ALL' && String(params.batchStatus) !== 'DEFAULT') {
      queryParams.batchStatus = params.batchStatus;
    }
    if (params?.batchType) {
      queryParams.batchType = params.batchType;
    }
    if (params?.sourceId) {
      queryParams.sourceId = params.sourceId;
    }
    const response = await axiosInstance.get('/order/batch/list', {
      params: queryParams,
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      timeout: 60000,
      transformResponse: [(data) => data],
    });
    const rawData = response.data;
    if (!rawData) return [];
    if (typeof rawData === 'object' && Array.isArray(rawData)) {
      return rawData;
    }
    if (typeof rawData === 'object' && (rawData as any).data && Array.isArray((rawData as any).data)) {
      return (rawData as any).data;
    }
    if (typeof rawData === 'string') {
      const trimmed = rawData.trim();
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
      const records: BatchOrderItem[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed)) {
              records.push(...parsed);
            } else if (parsed.data && Array.isArray(parsed.data)) {
              records.push(...parsed.data);
            } else {
              records.push(parsed);
            }
          }
        } catch {
          // Line parse error, continue
        }
      }
      if (records.length > 0) {
        return records;
      }
      // If line-by-line didn't parse, attempt full string parse
      try {
        const fullParsed = JSON.parse(trimmed);
        if (Array.isArray(fullParsed)) return fullParsed;
        if (Array.isArray(fullParsed?.data)) return fullParsed.data;
        if (typeof fullParsed === 'object') return [fullParsed];
      } catch {
        // Fall through
      }
      return records;
    }
    return [];
  },
  // 5. Trigger Asynchronous Validation for Batch
  validateBatch: async (batchId: number) => {
    const response = await axiosInstance.post(`/order/staging/validate/${batchId}`, {});
    return response.data;
  },
  // 6. Get Staging Summary for Batch (Short polling endpoint)
  getBatchSummary: async (batchId: number): Promise<BatchSummaryData> => {
    const response = await axiosInstance.get(`/order/staging/summary/${batchId}`);
    return response.data?.data || response.data;
  },
  // 7. Stream / Fetch Staging Rows matching an Error ID (NDJSON / JSON)
  getErrorOrders: async (batchId: number, errorId: number): Promise<StagingErrorOrder[]> => {
    const response = await axiosInstance.get(`/order/staging/error-orders`, {
      params: { batchId, errorId },
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data], // Keep raw string to parse NDJSON or JSON
    });
    const rawData = response.data;
    if (!rawData) return [];
    if (typeof rawData === 'object' && Array.isArray(rawData)) {
      return rawData;
    }
    if (typeof rawData === 'string') {
      const trimmed = rawData.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {
          // Fall through to NDJSON line parsing
        }
      }
      const lines = trimmed.split('\n').filter((line) => line.trim().length > 0);
      const records: StagingErrorOrder[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line.trim());
          if (parsed && typeof parsed === 'object') {
            records.push(parsed);
          }
        } catch (e) {
          console.warn('Failed to parse NDJSON line:', line);
        }
      }
      return records;
    }
    return [];
  },
  // 7b. Fetch Split Orders for Batch (NDJSON / JSON)
  getSplitOrders: async (batchId: number): Promise<StagingErrorOrder[]> => {
    const response = await axiosInstance.get(`/order/staging/split-orders`, {
      params: { batchId },
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });
    const rawData = response.data;
    if (!rawData) return [];
    if (typeof rawData === 'object' && Array.isArray(rawData)) {
      return rawData;
    }
    if (typeof rawData === 'string') {
      const trimmed = rawData.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {
          // Fall through
        }
      }
      const lines = trimmed.split('\n').filter((line) => line.trim().length > 0);
      const records: StagingErrorOrder[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line.trim());
          if (parsed && typeof parsed === 'object') {
            records.push(parsed);
          }
        } catch (e) {
          console.warn('Failed to parse NDJSON line in split-orders:', line);
        }
      }
      return records;
    }
    return [];
  },
  // 6. Revalidate Batch (Triggers async re-validation engine)
  revalidateBatch: async (batchId: number) => {
    const response = await axiosInstance.post(`/order/staging/validate/${batchId}`, {});
    return response.data;
  },
  // 7. Get Batch Validation Summary
  getValidationSummary: async (batchId: number): Promise<BatchSummaryData> => {
    const response = await axiosInstance.get(`/order/staging/summary/${batchId}`);
    return response.data;
  },
  // 8. Revalidate Single Staging Row (Synchronous)
  revalidateStagingRow: async (stagingId: number) => {
    const response = await axiosInstance.post(`/order/staging/revalidate/${stagingId}`, {});
    return response.data;
  },
  // 9. Update Incorrect Staging Row Data
  updateStagingRow: async (stagingId: number, data: Partial<StagingErrorOrder>) => {
    const response = await axiosInstance.put(`/order/staging/${stagingId}`, data);
    return response.data;
  },
  // 10. Submit Validated Batch
  submitBatch: async (batchId: number) => {
    const response = await axiosInstance.post('/order/submission/submit-batch', { batchId });
    return response.data;
  },
  // 11. Fetch Master Validation Errors (NDJSON / JSON)
  getMasterValidationErrors: async (): Promise<MasterValidationError[]> => {
    const response = await axiosInstance.get('/order/master/validation-error', {
      headers: {
        accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });
    const rawData = response.data;
    if (!rawData) return [];
    if (typeof rawData === 'object' && Array.isArray(rawData)) {
      return rawData;
    }
    if (typeof rawData === 'string') {
      const trimmed = rawData.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {
          // Fall through
        }
      }
      const lines = trimmed.split('\n').filter((line) => line.trim().length > 0);
      const list: MasterValidationError[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line.trim());
          if (parsed && typeof parsed === 'object') {
            list.push(parsed);
          }
        } catch (e) {
          // ignore bad lines
        }
      }
      return list;
    }
    return [];
  },
  // 12. Download Batch Orders File by Count Type (ALL, PASS, WARN, FAIL)
  downloadBatchOrders: async (batchId: number, type: 'ALL' | 'PASS' | 'WARN' | 'FAIL', batchNo?: string) => {
    return batchOrderService.downloadMultipleBatches([batchId], type, `${batchNo || `batch_${batchId}`}_${type.toLowerCase()}.xlsx`);
  },
  // 13. Download Multiple Selected Batches (Unified Excel)
  downloadMultipleBatches: async (batchIds: (number | string)[], type: string = 'ALL', defaultFileName?: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}' \\` : `  -H 'Authorization: Bearer <TOKEN>' \\`;
    const payload = {
      batchIds,
      type,
    };
    const initialFileName = defaultFileName || `orders_download_${Date.now()}.xlsx`;
    const curlCommand = `curl -X 'POST' \\
  'https://v2.lakeetech.com/order/batch/download' \\
  -H 'accept: */*' \\
  -H 'Content-Type: application/json' \\
${authHeader}  -d '${JSON.stringify(payload)}' \\
  --output '${initialFileName}'`;
    console.group('%c📥 [BATCH ORDER DOWNLOAD] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/order/batch/download');
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'POST');
    console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log('\n%c📋 cURL Download Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();
    try {
      const response = await axiosInstance.post(
        '/order/batch/download',
        payload,
        {
          responseType: 'blob',
          headers: {
            'Content-Type': 'application/json',
            accept: '*/*',
          },
        }
      );
      if (response.data instanceof Blob && response.data.type?.includes('json')) {
        const text = await response.data.text();
        try {
          const errObj = JSON.parse(text);
          if (errObj.message || errObj.error) {
            throw new Error(errObj.message || errObj.error);
          }
        } catch (pErr: any) {
          if (pErr.message && !pErr.message.includes('JSON')) throw pErr;
        }
      }
      let fileName = initialFileName;
      const contentDisposition = response.headers?.['content-disposition'] ? String(response.headers['content-disposition']) : '';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/);
        if (filenameMatch && filenameMatch[1]) {
          fileName = filenameMatch[1];
        }
      }
      console.group('%c✅ [BATCH ORDER DOWNLOAD] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
      console.log('%cDownloaded File Name:', 'color: #0ea5e9; font-weight: bold;', fileName);
      console.log('%cResponse Content-Type:', 'color: #64748b;', response.headers?.['content-type']);
      console.log('%cFile Size (Bytes):', 'color: #64748b;', response.data?.size || 'binary blob');
      console.log('\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
      console.groupEnd();
      const contentType = response.headers?.['content-type'] ? String(response.headers['content-type']) : 'application/octet-stream';
      const blob = new Blob([response.data], {
        type: contentType,
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.group('%c❌ [BATCH ORDER DOWNLOAD] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Message:', 'color: #ef4444; font-weight: bold;', err.message);
      console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      if (err.response?.data instanceof Blob) {
        const text = await err.response.data.text();
        try {
          const errObj = JSON.parse(text);
          throw new Error(errObj.message || errObj.error || 'Failed to download batch report Excel file.');
        } catch {
          // Fall through
        }
      }
      throw err;
    }
  },
  // 14. Initiate Async Export Job (Old ERP Layout / Large Datasets)
  initiateExportJob: async (batchIds: number[], type: string = 'ALL') => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}' \\` : `  -H 'Authorization: Bearer <TOKEN>' \\`;
    const payload = {
      batchIds,
      type,
    };
    const curlCommand = `curl -X 'POST' \\
  'https://v2.lakeetech.com/order/batch/export/order-details' \\
  -H 'accept: application/json' \\
  -H 'Content-Type: application/json' \\
${authHeader}  -d '${JSON.stringify(payload)}'`;
    console.group('%c🚀 [ASYNC EXPORT INITIATE] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/order/batch/export/order-details');
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'POST');
    console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();
    try {
      const response = await axiosInstance.post(
        '/order/batch/export/order-details',
        payload,
        {
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      console.group('%c✅ [ASYNC EXPORT INITIATE] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
      console.log('%cJob ID Created:', 'color: #0ea5e9; font-weight: bold;', response.data?.jobId || response.data?.data?.jobId);
      console.log('%cResponse Body:', 'color: #64748b;', response.data);
      console.groupEnd();
      return response.data; // { jobId: string, status: string, message?: string }
    } catch (err: any) {
      console.group('%c❌ [ASYNC EXPORT INITIATE] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status);
      console.log('%cError Response:', 'color: #ef4444; font-weight: bold;', err.response?.data);
      console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      throw err;
    }
  },
  // 15. Poll Async Export Job Status
  getExportJobStatus: async (jobId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}'` : `  -H 'Authorization: Bearer <TOKEN>'`;
    const curlCommand = `curl -X 'GET' \\
  'https://v2.lakeetech.com/order/batch/export/job/${jobId}' \\
  -H 'accept: application/json' \\
${authHeader}`;
    try {
      const response = await axiosInstance.get(`/order/batch/export/job/${jobId}`);
      console.group('%c🔄 [ASYNC EXPORT JOB STATUS] Polling Job: ' + jobId, 'color: #6366f1; font-weight: bold;');
      console.log('%cPoll Status:', 'color: #6366f1;', response.data?.status || 'UNKNOWN');
      console.log('%cProgress Percentage:', 'color: #0ea5e9;', (response.data?.progressPercentage ?? 0) + '%');
      console.log('%cProcessed Records:', 'color: #64748b;', response.data?.processedRecords ?? 0, '/', response.data?.totalRecords ?? 0);
      console.log('%cFinal File Name:', 'color: #10b981;', response.data?.fileName || 'Pending');
      console.log('\n%c📋 cURL Poll Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      return response.data;
    } catch (err: any) {
      console.group('%c⚠️ [ASYNC EXPORT JOB STATUS] Poll Error', 'color: #f59e0b; font-weight: bold;');
      console.log('%cError:', 'color: #ef4444;', err.response?.data || err.message);
      console.log('\n%c📋 cURL Poll Command:', 'color: #10b981;', curlCommand);
      console.groupEnd();
      throw err;
    }
  },
  // 16. Download Finalized Async Export File
  downloadExportFile: async (fileName: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}' \\` : `  -H 'Authorization: Bearer <TOKEN>' \\`;
    const curlCommand = `curl -X 'GET' \\
  'https://v2.lakeetech.com/order/batch/download/file/${fileName}' \\
  -H 'accept: */*' \\
${authHeader}  --output '${fileName}'`;
    console.group('%c📥 [ASYNC EXPORT FILE DOWNLOAD] Request & cURL', 'color: #10b981; font-weight: bold; font-size: 13px;');
    console.log('%cFile Name:', 'color: #0ea5e9; font-weight: bold;', fileName);
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', `https://v2.lakeetech.com/order/batch/download/file/${fileName}`);
    console.log('\n%c📋 cURL Download Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();
    try {
      const response = await axiosInstance.get(`/order/batch/download/file/${fileName}`, {
        responseType: 'blob',
      });
      console.group('%c✅ [ASYNC EXPORT FILE DOWNLOAD] Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', response.status);
      console.log('%cFile Size (Bytes):', 'color: #64748b;', response.data?.size || 'binary blob');
      console.groupEnd();
      const contentType = response.headers?.['content-type'] ? String(response.headers['content-type']) : 'application/octet-stream';
      const blob = new Blob([response.data], { type: contentType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.group('%c❌ [ASYNC EXPORT FILE DOWNLOAD] Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Message:', 'color: #ef4444; font-weight: bold;', err.message);
      console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      throw err;
    }
  },
  // 17. Update Template Date Format (with optional batch re-parsing)
  updateTemplateDateFormat: async (
    templateId: number | string,
    data: {
      batchId?: number;
      items: Array<{ fieldCode: string; dateFormat: string }>;
    }
  ) => {
    const endpoint = `/order/client-mapping/template/${templateId}/date-format`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}' \\` : `  -H 'Authorization: Bearer <TOKEN>' \\`;
    const curlCommand = `curl -X 'PATCH' \\
  'https://v2.lakeetech.com${endpoint}' \\
  -H 'accept: application/json' \\
  -H 'Content-Type: application/json' \\
${authHeader}  -d '${JSON.stringify(data, null, 2)}'`;
    console.group('%c📅 [UPDATE TEMPLATE DATE FORMAT] Request', 'color: #8b5cf6; font-weight: bold; font-size: 12px;');
    console.log('Endpoint:', endpoint);
    console.log('Payload:', data);
    console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();
    try {
      const response = await axiosInstance.patch(endpoint, data);
      return response.data;
    } catch (patchErr: any) {
      if (patchErr?.response?.status === 405 || patchErr?.response?.status === 404) {
        console.warn('PATCH not allowed, falling back to PUT for date-format');
        const putResponse = await axiosInstance.put(endpoint, data);
        return putResponse.data;
      }
      throw patchErr;
    }
  },

  // 18. Standalone Batch Date Re-parse
  reparseBatchDates: async (batchId: number) => {
    const endpoint = `/order/staging/reparse-dates/${batchId}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? `  -H 'Authorization: Bearer ${token}'` : `  -H 'Authorization: Bearer <TOKEN>'`;
    const curlCommand = `curl -X 'POST' \\
  'https://v2.lakeetech.com${endpoint}' \\
  -H 'accept: application/json' \\
${authHeader}`;
    console.group('%c🔄 [STANDALONE BATCH DATE RE-PARSE] Request', 'color: #0284c7; font-weight: bold; font-size: 12px;');
    console.log('Endpoint:', endpoint);
    console.log('\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();
    const response = await axiosInstance.post(endpoint, {});
    return response.data;
  },

  // 19. Fetch Client Mapping Templates List
  getClientMappingTemplates: async (): Promise<any[]> => {
    const response = await axiosInstance.get<string>('/order/client-mapping/template/list', {
      headers: { Accept: 'application/x-ndjson, application/json, */*' },
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    const raw = response.data;
    if (typeof raw === 'string') {
      return raw
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
    if (Array.isArray(raw)) return raw;
    return [];
  },

  // 20. Download Original Uploaded File for a Batch
  downloadOriginalBatchFile: async (batchId: number, batchNo?: string) => {
    const endpoint = `/order/batch/${batchId}/download/original`;
    const response = await axiosInstance.get(endpoint, {
      responseType: 'blob',
      headers: {
        accept: '*/*',
      },
    });

    if (response.data instanceof Blob && response.data.type?.includes('json')) {
      const text = await response.data.text();
      try {
        const errObj = JSON.parse(text);
        if (errObj.message || errObj.error) {
          throw new Error(errObj.message || errObj.error);
        }
      } catch (pErr: any) {
        if (pErr.message && !pErr.message.includes('JSON')) throw pErr;
      }
    }

    let fileName = `${batchNo || `batch_${batchId}`}_original.xlsx`;
    const contentDisposition = response.headers?.['content-disposition']
      ? String(response.headers['content-disposition'])
      : '';
    if (contentDisposition) {
      const filenameMatch = contentDisposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = decodeURIComponent(filenameMatch[1].trim());
      }
    }

    const contentType = response.headers?.['content-type']
      ? String(response.headers['content-type'])
      : 'application/octet-stream';
    const blob = new Blob([response.data], { type: contentType });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
