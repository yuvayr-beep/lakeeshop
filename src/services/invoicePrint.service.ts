import axiosInstance from '@/lib/axios';
import {
  InvoiceListItem,
  PendingInvoiceGroupItem,
  InvoiceBatchItem,
  InvoiceBatchFilterParams,
  InvoicePrintLayoutFormat,
  InvoiceDocType,
  ValidateIdentifiersPayload,
  ValidateIdentifiersResponseData,
  ValidReprintItem,
  ReprintRequestPayload,
  ClientShipModePendingItem,
  BatchPrintRequestPayload,
  WarehouseDispatchQueueItem,
  PdfPrintJobResponse,
  SingleReshipInvoiceItem,
} from '@/types/invoicePrint';

// Helper to parse NDJSON strings, JSON arrays, or wrapped objects into typed arrays
const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (typeof raw === 'string') {
    const trimmedRaw = raw.trim();
    if (trimmedRaw.startsWith('[') || trimmedRaw.startsWith('{')) {
      try {
        const parsedJson = JSON.parse(trimmedRaw);
        if (Array.isArray(parsedJson)) return parsedJson;
        if (parsedJson && typeof parsedJson === 'object') {
          if (Array.isArray(parsedJson.data)) return parsedJson.data;
          if (Array.isArray(parsedJson.items)) return parsedJson.items;
          if (parsedJson.data && typeof parsedJson.data === 'object') return [parsedJson.data];

          // If it's a key-value object mapping like { "1": 15, "2": 20 }
          const keys = Object.keys(parsedJson);
          if (keys.length > 0 && typeof parsedJson[keys[0]] === 'number') {
            return keys.map((k) => ({
              groupId: Number(k) || 0,
              groupName: `Group ${k}`,
              pendingCount: Number(parsedJson[k]),
            })) as any;
          }
        }
      } catch {
        // Fall through to NDJSON line-by-line parsing
      }
    }

    const parsed: T[] = [];
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) {
        try {
          const item = JSON.parse(trimmed);
          if (Array.isArray(item)) {
            parsed.push(...item);
          } else {
            parsed.push(item);
          }
        } catch (e) {
          console.error('Error parsing NDJSON line:', trimmed, e);
        }
      }
    });
    return parsed;
  }
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.items)) return raw.items;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
  }
  return [];
};

async function decodeBlobErrorMessage(blob: Blob, fallbackStatus?: number): Promise<string> {
  try {
    const errorText = await blob.text();
    if (!errorText || !errorText.trim()) {
      return fallbackStatus ? `HTTP ${fallbackStatus} Error` : 'Unknown server error';
    }

    // Try parsing as JSON first
    try {
      const parsed = JSON.parse(errorText);
      if (parsed.message) return parsed.message;
      if (parsed.error) return parsed.error;
    } catch {
      // Handle HTML / Nginx error pages gracefully
      if (
        errorText.includes('504 Gateway Time-out') ||
        errorText.includes('504 Gateway Timeout') ||
        fallbackStatus === 504
      ) {
        return 'Server Timeout (HTTP 504 Gateway Time-out): The backend server at v2.lakeetech.com took more than 60s to generate the PDF. Group 51:IND likely contains a large number of orders exceeding Nginx proxy_read_timeout. Try using 4x6 Thermal format or smaller batches.';
      }
      if (errorText.includes('502 Bad Gateway') || fallbackStatus === 502) {
        return 'Server Error (HTTP 502 Bad Gateway): Upstream print service is unreachable or restarting.';
      }
      if (errorText.includes('503 Service') || fallbackStatus === 503) {
        return 'Server Error (HTTP 503 Service Temporarily Unavailable): The print server is temporarily overloaded.';
      }
      if (errorText.includes('<html') || errorText.includes('<!DOCTYPE')) {
        return fallbackStatus ? `HTTP ${fallbackStatus} Server Error` : 'Unexpected server error';
      }
      return errorText.length > 250 ? `${errorText.substring(0, 250)}...` : errorText;
    }
  } catch {
    // ignore
  }
  return fallbackStatus ? `HTTP ${fallbackStatus} Error` : 'Failed to process print request';
}

export const invoicePrintService = {
  // 1. Fetch Invoice List Preview (NDJSON / JSON)
  // GET /courier/invoice/list/preview
  getInvoiceListPreview: async (): Promise<InvoiceListItem[]> => {
    const url = '/courier/invoice/list/preview';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token
      ? ` \\\n  -H "Authorization: Bearer ${token}"`
      : ' \\\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X GET "https://v2.lakeetech.com${url}" \\\n  -H "Accept: application/x-ndjson, application/json, */*"${authHeader}`;
    const localCurl = `curl -X GET "${origin}/api/proxy${url}" \\\n  -H "Accept: application/x-ndjson, application/json, */*"${authHeader}`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      '%c🚀 [Invoice List Preview] REQUEST cURL (Swagger):',
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      '%c🚀 [Invoice List Preview] REQUEST cURL (Local Proxy):',
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    const parsed = parseNdjson<InvoiceListItem>(response.data);

    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );
    console.log(
      '%c📥 [Invoice List Preview] COMPLETE RESPONSE DETAILS:',
      'color: #059669; font-weight: bold; font-size: 13px;'
    );
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Raw Response Data:', response.data);
    console.log(`Parsed Preview Items (${parsed.length}):`, parsed);
    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );

    return parsed;
  },

  // 2. Fetch Pending Invoice Counts by Group
  // GET /courier/invoice/pending-counts
  getPendingCounts: async (): Promise<PendingInvoiceGroupItem[]> => {
    const url = '/courier/invoice/pending-counts';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X 'GET' \\n  'https://v2.lakeetech.com${url}' \\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\n  '${origin}/api/proxy${url}' \\n  -H 'accept: application/json'${authHeader}`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      '%c🚀 [Pending Invoice Counts] REQUEST cURL (Swagger):',
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      '%c🚀 [Pending Invoice Counts] REQUEST cURL (Local Proxy):',
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    const [countsResult, groupsResult] = await Promise.allSettled([
      axiosInstance.get(url, {
        headers: {
          Accept: 'application/json',
        },
      }),
      axiosInstance.get('/courier/invoice-group', {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
      }),
    ]);

    let response: any = null;
    if (countsResult.status === 'fulfilled') {
      response = countsResult.value;
    } else {
      console.error('Failed to fetch pending counts:', countsResult.reason);
      throw countsResult.reason;
    }

    // Build master invoice group name lookup map
    const groupNameMap = new Map<number, string>();
    if (groupsResult.status === 'fulfilled' && groupsResult.value?.data) {
      try {
        const parsedGroups = parseNdjson<any>(groupsResult.value.data);
        if (Array.isArray(parsedGroups)) {
          parsedGroups.forEach((item: any) => {
            const gId = Number(item?.id ?? item?.groupId);
            const gName = item?.groupName || item?.name;
            if (gId && gName) {
              groupNameMap.set(gId, String(gName).trim());
            }
          });
        }
      } catch (err) {
        console.warn('Error parsing master invoice groups for groupName lookup:', err);
      }
    }

    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );
    console.log(
      '%c📥 [Pending Invoice Counts] COMPLETE RESPONSE DETAILS:',
      'color: #059669; font-weight: bold; font-size: 13px;'
    );
    console.log('Status Code:', response?.status, response?.statusText);
    console.log('Response Headers:', response?.headers);
    console.log('Raw Response Data:', response?.data);
    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );

    let rawList: any[] = [];
    const resData = response?.data;
    if (Array.isArray(resData)) {
      rawList = resData;
    } else if (resData && Array.isArray(resData.data)) {
      rawList = resData.data;
    } else if (typeof resData === 'string') {
      try {
        const parsed = JSON.parse(resData);
        if (Array.isArray(parsed)) rawList = parsed;
        else if (parsed && Array.isArray(parsed.data)) rawList = parsed.data;
        else rawList = parseNdjson(resData);
      } catch {
        rawList = parseNdjson(resData);
      }
    }

    // Normalize returned group items: preserve subGroup, enrich groupName if needed, and filter pendingCount > 0
    const normalized: PendingInvoiceGroupItem[] = rawList
      .filter((item: any) => item && typeof item === 'object')
      .map((item: any) => {
        const gId = Number(item.groupId ?? item.id ?? item.clientId ?? 0);
        const subGroup = item.subGroup ? String(item.subGroup).trim().toUpperCase() : 'IND';
        const groupKey = item.groupKey
          ? String(item.groupKey).trim()
          : subGroup
            ? `${gId}:${subGroup}`
            : String(gId);
        const masterName = groupNameMap.get(gId);
        const apiName =
          item.groupName && !String(item.groupName).startsWith('Group ')
            ? String(item.groupName).trim()
            : null;
        const fallbackName = item.name || item.clientName || null;
        const baseName = apiName || masterName || fallbackName || `Group #${gId}`;
        const finalName =
          subGroup && subGroup !== 'IND' && !baseName.toUpperCase().includes(subGroup)
            ? `${baseName} ${subGroup}`
            : baseName;

        return {
          groupId: gId,
          groupName: String(apiName || finalName).trim(),
          subGroup,
          groupKey,
          pendingCount: Number(
            item.pendingCount ?? item.count ?? item.totalPending ?? item.total ?? 0
          ),
        };
      })
      .filter((item) => (item.pendingCount || 0) > 0);

    console.log(
      '%c✅ Normalized Pending Groups Result (pendingCount > 0):',
      'color: #059669; font-weight: bold;',
      normalized
    );
    return normalized;
  },

  // 3. Print Invoices by Group IDs / Group Keys (1x1 Thermal, 1x4 Sheet, Multi Packing Slip, or 4x6 Zebra Industrial Thermal)
  // For 1x4: POST /courier/invoice/print/1x4/{groupId}?docType={docType} where {groupId} is comma-separated groupKey(s), e.g. 42:BULK,42:IND
  // For others: POST /courier/invoice/print/{format} with body { groupIds: number[], docType: string }
  printInvoices: async (
    groupIds: (number | string)[] | string,
    format: InvoicePrintLayoutFormat,
    docType: InvoiceDocType = 'challan'
  ): Promise<void> => {
    const rawList = Array.isArray(groupIds)
      ? groupIds
      : typeof groupIds === 'string'
        ? groupIds.split(',')
        : [groupIds];

    // Clean list of groupKey strings (e.g. ["42:BULK", "42:IND"] or ["27:IND"])
    const groupKeys: string[] = Array.from(
      new Set(rawList.map((id) => String(id).trim()).filter(Boolean))
    );

    if (groupKeys.length === 0) {
      throw new Error('No valid invoice group IDs or group keys provided.');
    }

    // Extract numeric group IDs for formats that require JSON body with numeric IDs
    const numericGroupIds: number[] = Array.from(
      new Set(
        groupKeys
          .map((k) => {
            if (k.includes(':')) {
              const part = k.split(':')[0].trim();
              const num = Number(part);
              return !isNaN(num) && num > 0 ? num : null;
            }
            const matched = k.match(/^\d+/);
            if (matched) {
              const num = Number(matched[0]);
              return !isNaN(num) && num > 0 ? num : null;
            }
            const num = Number(k);
            return !isNaN(num) && num > 0 ? num : null;
          })
          .filter((id): id is number => typeof id === 'number' && !isNaN(id) && id > 0)
      )
    );

    const is1x4 = format === '1x4';
    let url: string;
    let payloadBody: any;
    const headers: Record<string, string> = {
      Accept: 'application/pdf',
    };

    if (is1x4) {
      // 1x4 format accepts comma-separated groupKey(s) directly in the path parameter
      // e.g. /courier/invoice/print/1x4/42%3ABULK%2C42%3AIND?docType=challan
      const joinedKeys = groupKeys.join(',');
      const encodedPathKeys = encodeURIComponent(joinedKeys);
      url = `/courier/invoice/print/1x4/${encodedPathKeys}?docType=${encodeURIComponent(docType)}`;
      payloadBody = ''; // Swagger expects empty string payload (-d '')
    } else {
      if (numericGroupIds.length === 0) {
        throw new Error('No valid numeric invoice group IDs provided.');
      }
      url = `/courier/invoice/print/${format}`;
      payloadBody = {
        groupIds: numericGroupIds,
        docType,
      };
      headers['Content-Type'] = 'application/json';
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    // Build cURL commands (both Direct Swagger backend and Local Proxy)
    const authHeaderSwagger = token
      ? ` \\\n  -H 'Authorization: Bearer ${token}'`
      : " \\\n  -H 'Authorization: Bearer YOUR_TOKEN_HERE'";

    let swaggerCurl: string;
    let localCurl: string;

    if (is1x4) {
      swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/pdf'${authHeaderSwagger} \\\n  -d ''`;
      localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/pdf'${authHeaderSwagger} \\\n  -d ''`;
    } else {
      swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/pdf'${authHeaderSwagger} \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify(payloadBody, null, 2)}'`;
      localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/pdf'${authHeaderSwagger} \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify(payloadBody, null, 2)}'`;
    }

    console.groupCollapsed(
      `%c🚀 [PRINT INVOICE: ${format.toUpperCase()}] POST ${url}`,
      'color: #2563eb; font-weight: bold;'
    );
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    if (!is1x4) {
      console.log('Payload Body:', payloadBody);
    }
    console.groupEnd();

    let response;
    try {
      response = await axiosInstance.post(
        url,
        payloadBody,
        {
          headers,
          responseType: 'blob',
          timeout: 1200000, // 20 minutes timeout for heavy multi-group PDF invoice generation
        }
      );
    } catch (err: any) {
      // Decode blob error if available
      if (err?.response?.data instanceof Blob) {
        err.message = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      }

      // If single group and received 404/405 on body-based endpoint, attempt legacy path fallback
      if (
        !is1x4 &&
        (err?.response?.status === 404 || err?.response?.status === 405) &&
        groupKeys.length === 1
      ) {
        const legacyKey = encodeURIComponent(groupKeys[0]);
        const legacyUrl = `/courier/invoice/print/${format}/${legacyKey}?docType=${encodeURIComponent(docType)}`;
        try {
          response = await axiosInstance.post(
            legacyUrl,
            '',
            {
              headers: { Accept: 'application/pdf' },
              responseType: 'blob',
              timeout: 1200000,
            }
          );
        } catch {
          throw err;
        }
      } else {
        throw err;
      }
    }

    // Check if the server returned JSON instead of PDF (e.g. HTTP 200 with { success: false, message: "No pending invoices found..." })
    const contentTypeHeader = String(response.headers?.['content-type'] || '');
    if (
      contentTypeHeader.includes('application/json') ||
      (response.data instanceof Blob && response.data.type?.includes('application/json'))
    ) {
      let errorMessage = 'Failed to generate invoice PDF';
      try {
        const text =
          response.data instanceof Blob
            ? await response.data.text()
            : typeof response.data === 'string'
              ? response.data
              : JSON.stringify(response.data);
        const parsed = JSON.parse(text);
        if (parsed.message) {
          errorMessage = parsed.message;
        } else if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch {
        // ignore
      }
      throw new Error(errorMessage);
    }

    // Determine filename from Content-Disposition header if provided by server
    const safeKeyString = groupKeys
      .map((k) => k.replace(/[^a-zA-Z0-9_-]/g, '_'))
      .join('_');
    let fileName =
      format === 'thermal-4x6'
        ? `invoice_thermal4x6_${safeKeyString}.pdf`
        : `Invoice_Print_${format}_${safeKeyString}_${Date.now()}.pdf`;

    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    console.groupCollapsed(
      `%c📥 [PRINT INVOICE: ${format.toUpperCase()}] COMPLETE RESPONSE DETAILS`,
      'color: #059669; font-weight: bold;'
    );
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Content-Type:', response.headers?.['content-type']);
    console.log('Blob Size (Bytes):', response.data?.size);
    console.log('Resolved Filename:', fileName);
    console.groupEnd();

    // Create Blob URL for PDF
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    // If server specifies attachment, format is 1x4, thermal-4x6, or multiple groups are selected, trigger direct download
    const isAttachment = contentDisposition
      ? String(contentDisposition).toLowerCase().includes('attachment')
      : false;

    if (is1x4 || format === 'thermal-4x6' || isAttachment || groupKeys.length > 1) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } else {
      // Open PDF preview in a new window/tab for instant viewing and browser printing
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      }
    }
  },

  // 3b. Submit Async Group Invoice Print Job
  // POST /courier/invoice/print/job/submit?format={format}&docType={docType}
  submitGroupPrintJob: async (
    groupIds: (number | string)[] | string,
    format: InvoicePrintLayoutFormat = '1x4',
    docType: InvoiceDocType = 'challan'
  ): Promise<PdfPrintJobResponse> => {
    const rawList = Array.isArray(groupIds)
      ? groupIds
      : typeof groupIds === 'string'
        ? groupIds.split(',')
        : [groupIds];

    const groupKeys: string[] = Array.from(
      new Set(rawList.map((id) => String(id).trim()).filter(Boolean))
    );

    if (groupKeys.length === 0) {
      throw new Error('No valid invoice group IDs or group keys provided.');
    }

    const url = `/courier/invoice/print/job/submit?format=${encodeURIComponent(format)}&docType=${encodeURIComponent(docType)}`;
    const payload = {
      groupIds: groupKeys,
      docType,
    };

    try {
      const response = await axiosInstance.post(url, payload, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });

      if (response.data && response.data.success === false) {
        throw new Error(response.data.message || 'Failed to submit print job');
      }

      const jobData: PdfPrintJobResponse = response.data?.data || response.data;
      if (!jobData?.jobId) {
        throw new Error(response.data?.message || 'Print job ID was not returned by the server');
      }
      return jobData;
    } catch (err: any) {
      if (err?.response?.data instanceof Blob) {
        err.message = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      } else if (err?.response?.data?.message) {
        err.message = err.response.data.message;
      }
      throw err;
    }
  },

  // 3c. Poll Async Group Invoice Print Job Status
  // GET /courier/invoice/print/job/{jobId}/status
  getGroupPrintJobStatus: async (jobId: string): Promise<PdfPrintJobResponse> => {
    const url = `/courier/invoice/print/job/${encodeURIComponent(jobId)}/status`;
    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.success === false) {
      throw new Error(response.data.message || 'Failed to check print job status');
    }

    return response.data?.data || response.data;
  },

  // 3d. Download Completed Async Group Invoice PDF
  // GET /courier/invoice/print/job/{jobId}/download
  downloadGroupPrintJobPdf: async (
    jobId: string,
    fallbackFilename?: string | null
  ): Promise<void> => {
    const url = `/courier/invoice/print/job/${encodeURIComponent(jobId)}/download`;
    let response;
    try {
      response = await axiosInstance.get(url, {
        headers: {
          Accept: 'application/pdf',
        },
        responseType: 'blob',
        timeout: 1200000,
      });
    } catch (err: any) {
      if (err?.response?.data instanceof Blob) {
        err.message = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      }
      throw err;
    }

    const contentTypeHeader = String(response.headers?.['content-type'] || '');
    if (
      contentTypeHeader.includes('application/json') ||
      (response.data instanceof Blob && response.data.type?.includes('application/json'))
    ) {
      const text =
        response.data instanceof Blob
          ? await response.data.text()
          : typeof response.data === 'string'
            ? response.data
            : JSON.stringify(response.data);
      let errorMessage = 'Failed to download generated PDF';
      try {
        const parsed = JSON.parse(text);
        errorMessage = parsed.message || parsed.error || errorMessage;
      } catch {
        // ignore
      }
      throw new Error(errorMessage);
    }

    let fileName = fallbackFilename || `invoice_${jobId}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const blob = new Blob([response.data], {
      type: contentTypeHeader || 'application/pdf',
    });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
  },

  // 4. Fetch Created Invoice Batches List
  // GET /courier/invoice/batch/list
  getInvoiceBatchList: async (params?: InvoiceBatchFilterParams): Promise<InvoiceBatchItem[]> => {
    const queryParams = new URLSearchParams();
    if (params?.startDate) queryParams.append('startDate', params.startDate);
    if (params?.endDate) queryParams.append('endDate', params.endDate);
    if (params?.groupId && String(params.groupId) !== 'ALL')
      queryParams.append('groupId', String(params.groupId));
    if (params?.clientId && String(params.clientId) !== 'ALL')
      queryParams.append('clientId', String(params.clientId));

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const url = `/courier/invoice/batch/list${queryString}`;

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return [];
  },

  // 5. Reprint Invoice Format (thermal-4x6, 1x1, 1x4, multi)
  // POST /courier/invoice/reprint/{format}?docType={docType} with body { type: 'BATCH_NO', batchIds: [...], values: [...] }
  reprintInvoiceFormat: async (
    batchNos: string[],
    format: InvoicePrintLayoutFormat,
    docType?: InvoiceDocType,
    batchIds?: number[]
  ): Promise<void> => {
    const query = docType ? `?docType=${docType}` : '';
    const url = `/courier/invoice/reprint/${format}${query}`;

    // Extract numeric batch IDs (e.g. 87181, 87179, 87178)
    const numericBatchIds: number[] = (batchIds && batchIds.length > 0)
      ? batchIds
      : batchNos
          .map((no) => {
            const num = Number(no);
            return isNaN(num) ? null : num;
          })
          .filter((n): n is number => n !== null && n > 0);

    const payload: Record<string, any> = {
      type: 'BATCH_NO',
      batchIds: numericBatchIds,
      values: numericBatchIds.length > 0 ? numericBatchIds : batchNos,
      batchNos: batchNos,
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        userId = decoded.userId || decoded.sub || decoded.id;
      } catch {}
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf, application/json, */*',
    };

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;
    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `%c🚀 [REPRINT INVOICE ${format.toUpperCase()}] REQUEST cURL (Swagger):`,
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      `%c🚀 [REPRINT INVOICE ${format.toUpperCase()}] REQUEST cURL (Local Proxy):`,
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Batches:', batchNos, 'Format:', format, 'DocType:', docType);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(url, payload, {
        headers,
        responseType: 'blob',
        timeout: 1200000, // 20 minutes timeout for heavy batch PDF generation
      });
    } catch (err: any) {
      let errorMsg = `Failed to reprint ${format} invoice`;
      if (err?.response?.data instanceof Blob) {
        errorMsg = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      } else if (err?.message) {
        errorMsg = err.message;
      }
      throw new Error(errorMsg);
    }

    let fileName = `Reprint_${format}_${batchNos.join('_')}_${Date.now()}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  },

  // 6. Print Packing Slip Batch (PS)
  // POST /courier/packing-slip/print/batch/{batchId}
  printPackingSlipBatch: async (batchIds: (number | string)[]): Promise<void> => {
    const idsString = Array.isArray(batchIds) ? batchIds.join(',') : String(batchIds);
    const url = `/courier/packing-slip/print/batch/${idsString}`;

    const response = await axiosInstance.post(
      url,
      {},
      {
        headers: {
          Accept: 'application/pdf, application/json, */*',
        },
        responseType: 'blob',
      }
    );

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      const filename = `Packing_Slip_Batch_${idsString}_${Date.now()}.pdf`;
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  },

  // 6b. Download Reprint Invoice List Excel Spreadsheet for selected batch IDs
  // POST /courier/invoice/reprint/invoice-list/download
  downloadReprintInvoiceList: async (batchIds: (number | string)[]): Promise<void> => {
    const numericBatchIds = batchIds
      .map((id) => Number(id))
      .filter((n) => !isNaN(n) && n > 0);

    if (numericBatchIds.length === 0) {
      throw new Error('Please select at least one batch with a valid ID');
    }

    const payload = {
      invoiceBatchIds: numericBatchIds,
    };

    const primaryUrl = '/courier/invoice/reprint/invoice-list/download';
    const fallbackUrl = 'https://v2.lakeetech.com/courier/invoice/reprint/invoice-list/download';

    let response;
    try {
      response = await axiosInstance.post(primaryUrl, payload, {
        headers: {
          Accept: 'application/octet-stream, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'blob',
      });
    } catch (err: any) {
      console.warn('[Reprint Invoice List Download] Proxy attempt failed, trying direct backend...', err?.message);
      response = await axiosInstance.post(fallbackUrl, payload, {
        headers: {
          Accept: 'application/octet-stream, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
          'Content-Type': 'application/json',
        },
        responseType: 'blob',
      });
    }

    let fileName = `reprint_invoice_list_${Date.now()}.xlsx`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const contentType =
      response.headers?.['content-type']
        ? String(response.headers['content-type'])
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  // 7. Download Pending Invoice List Excel Spreadsheet
  // GET /courier/invoice/list/download
  downloadInvoiceListExcel: async (): Promise<void> => {
    const primaryUrl = '/courier/invoice/list/download';
    const fallbackUrl = '/courier/invoice/print/list/excel';

    let response;
    try {
      response = await axiosInstance.get(primaryUrl, {
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        responseType: 'blob',
      });
    } catch (err: any) {
      response = await axiosInstance.get(fallbackUrl, {
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        responseType: 'blob',
      });
    }

    let fileName = `Invoice_List_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1];
      }
    }

    const contentType = response.headers?.['content-type']
      ? String(response.headers['content-type'])
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  // Shared helper to construct ReprintRequestPayload from validated items
  // 8. Validate Submitted Identifiers for Batch Reprint
  // POST /courier/invoice/reprint/validate
  validateReprintIdentifiers: async (
    identifiers: string[]
  ): Promise<ValidateIdentifiersResponseData> => {
    const url = '/courier/invoice/reprint/validate';
    const payload: ValidateIdentifiersPayload = { identifiers };

    const response = await axiosInstance.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data;
  },

  // 9a. Fetch Batch Reprint PDF Blob without opening/downloading it directly
  // POST /courier/invoice/reprint/{format}?docType={docType}
  fetchReprintValidIdentifiersBlob: async (
    payload: ReprintRequestPayload,
    format: InvoicePrintLayoutFormat | 'ps',
    docType: InvoiceDocType = 'challan'
  ): Promise<{ blob: Blob; fileName: string }> => {
    const isPs = format === 'ps';
    const batchIdParam = payload.batchNos?.[0] || '1';
    const url = isPs
      ? `/courier/packing-slip/reprint/batch/${batchIdParam}`
      : `/courier/invoice/reprint/${format}?docType=${docType}`;

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        userId = decoded.userId || decoded.sub || decoded.id;
      } catch {}
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf, application/json, */*',
    };

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;
    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `%c🚀 [BATCH REPRINT ${format.toUpperCase()}] REQUEST cURL (Swagger):`,
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      `%c🚀 [BATCH REPRINT ${format.toUpperCase()}] REQUEST cURL (Local Proxy):`,
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Payload:', payload, 'DocType:', docType);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(url, payload, {
        headers,
        responseType: 'blob',
        timeout: 1200000, // 20 minutes timeout for heavy batch PDF generation
      });
    } catch (err: any) {
      let errorMsg = `Failed to reprint ${format} invoice`;
      if (err?.response?.data instanceof Blob) {
        errorMsg = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      } else if (err?.message) {
        errorMsg = err.message;
      }
      throw new Error(errorMsg);
    }

    let fileName = `Batch_Reprint_${format}_${Date.now()}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    if (contentType.includes('application/json')) {
      const errorMsg = await decodeBlobErrorMessage(response.data, response.status);
      throw new Error(errorMsg);
    }

    const blob = new Blob([response.data], { type: contentType });
    if (blob.size === 0) {
      throw new Error(`Batch Reprint (${format}) returned an empty PDF.`);
    }

    return { blob, fileName };
  },

  // 9. Execute Batch Reprint (thermal-4x6, 1x1, 1x4, Multi, or PS) for Valid Identifiers
  // POST /courier/invoice/reprint/{format}?docType={docType}
  reprintValidIdentifiers: async (
    payload: ReprintRequestPayload,
    format: InvoicePrintLayoutFormat | 'ps',
    docType: InvoiceDocType = 'challan',
    options?: { autoDownload?: boolean }
  ): Promise<void> => {
    const { blob, fileName } = await invoicePrintService.fetchReprintValidIdentifiersBlob(
      payload,
      format,
      docType
    );
    const blobUrl = window.URL.createObjectURL(blob);

    if (options?.autoDownload) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } else {
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      }
    }
  },

  // 10. Fetch Client & Ship Mode Pending Counts
  // GET /courier/invoice/pending-counts/client-shipmode
  getClientShipModePendingCounts: async (): Promise<ClientShipModePendingItem[]> => {
    const url = '/courier/invoice/pending-counts/client-shipmode';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X 'GET' \\n  'https://v2.lakeetech.com${url}' \\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\n  '${origin}/api/proxy${url}' \\n  -H 'accept: application/json'${authHeader}`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      '%c🚀 [Client & ShipMode Pending Counts] REQUEST cURL (Swagger):',
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      '%c🚀 [Client & ShipMode Pending Counts] REQUEST cURL (Local Proxy):',
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );
    console.log(
      '%c📥 [Client & ShipMode Pending Counts] COMPLETE RESPONSE DETAILS:',
      'color: #059669; font-weight: bold; font-size: 13px;'
    );
    console.log('Status Code:', response?.status, response?.statusText);
    console.log('Response Headers:', response?.headers);
    console.log('Raw Response Data:', response?.data);
    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );

    let rawList: any[] = [];
    const resData = response?.data;
    if (Array.isArray(resData)) {
      rawList = resData;
    } else if (resData && Array.isArray(resData.data)) {
      rawList = resData.data;
    } else if (typeof resData === 'string') {
      try {
        const parsed = JSON.parse(resData);
        if (Array.isArray(parsed)) rawList = parsed;
        else if (parsed && Array.isArray(parsed.data)) rawList = parsed.data;
      } catch {
        // fallback
      }
    }

    // Filter out items where pendingCount <= 0
    const normalized: ClientShipModePendingItem[] = rawList
      .filter((item: any) => item && typeof item === 'object')
      .map((item: any) => ({
        clientId: Number(item.clientId ?? item.id ?? 0),
        clientName: String(item.clientName ?? item.name ?? `Client ${item.clientId ?? ''}`).trim(),
        shipMode: String(item.shipMode ?? item.mode ?? '')
          .trim()
          .toUpperCase(),
        pendingCount: Number(item.pendingCount ?? item.count ?? 0),
      }))
      .filter((item) => (item.pendingCount || 0) > 0);

    console.log(
      '%c✅ Normalized Client & ShipMode Result (pendingCount > 0):',
      'color: #059669; font-weight: bold;',
      normalized
    );
    return normalized;
  },

  // 11. Print Client & Ship Mode Invoices (1x1, 1x4, multi, or thermal-4x6)
  // POST /courier/invoice/print/client-shipmode/{format}
  printClientShipModeInvoices: async (
    items: { clientId: number; shipMode: string }[],
    format: InvoicePrintLayoutFormat,
    docType: InvoiceDocType = 'challan'
  ): Promise<void> => {
    // Build query params
    const queryParams = new URLSearchParams();
    queryParams.append('docType', docType);
    if (items.length === 1) {
      queryParams.append('clientId', String(items[0].clientId));
      queryParams.append('shipMode', items[0].shipMode);
    }

    const url = `/courier/invoice/print/client-shipmode/${format}?${queryParams.toString()}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        userId = payload.userId || payload.sub || payload.id;
      } catch {
        // ignore jwt decode errors
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf, application/json, */*',
    };

    const bodyPayload = items.map((i) => ({
      clientId: i.clientId,
      shipMode: i.shipMode,
    }));

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(bodyPayload)}'`;

    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(bodyPayload)}'`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `%c🚀 [PRINT CLIENT & SHIPMODE: ${format.toUpperCase()}] REQUEST cURL (Swagger):`,
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      `%c🚀 [PRINT CLIENT & SHIPMODE: ${format.toUpperCase()}] REQUEST cURL (Local Proxy):`,
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Request Details:', {
      endpoint: url,
      format,
      items,
      docType,
      headers,
    });
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(url, bodyPayload, {
        headers,
        responseType: 'blob',
        timeout: 1200000, // 20 minutes timeout for heavy client/shipmode batch PDF generation
      });
    } catch (err: any) {
      console.log(
        '%c===================================================',
        'color: #ef4444; font-weight: bold;'
      );
      console.log(
        `%c❌ [PRINT CLIENT & SHIPMODE: ${format.toUpperCase()}] REQUEST FAILED:`,
        'color: #ef4444; font-weight: bold; font-size: 13px;'
      );
      console.error('Status Code:', err?.response?.status, err?.response?.statusText);
      console.error('Response Headers:', err?.response?.headers);

      if (err?.response?.data instanceof Blob) {
        err.message = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
        console.error('Decoded Error Message:', err.message);
      } else {
        console.error('Error Response Data:', err?.response?.data || err?.message);
      }
      console.log(
        '%c===================================================',
        'color: #ef4444; font-weight: bold;'
      );
      throw err;
    }

    let fileName =
      format === 'thermal-4x6'
        ? `client_shipmode_thermal4x6_${Date.now()}.pdf`
        : `ClientShipMode_Print_${format}_${Date.now()}.pdf`;

    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );
    console.log(
      `%c📥 [PRINT CLIENT & SHIPMODE: ${format.toUpperCase()}] COMPLETE RESPONSE DETAILS:`,
      'color: #059669; font-weight: bold; font-size: 13px;'
    );
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Blob Size (Bytes):', response.data?.size);
    console.log('Resolved Filename:', fileName);
    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    const isAttachment = contentDisposition
      ? String(contentDisposition).toLowerCase().includes('attachment')
      : false;

    if (format === 'thermal-4x6' || isAttachment) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } else {
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      }
    }
  },

  // 12. Batch Print Invoices (1x1, 1x4, multi, or thermal-4x6)
  // POST /courier/invoice/print/batch/{format}?docType={docType}
  batchPrintInvoices: async (
    payload: BatchPrintRequestPayload,
    format: InvoicePrintLayoutFormat,
    docType: InvoiceDocType = 'challan'
  ): Promise<void> => {
    const url = `/courier/invoice/print/batch/${format}?docType=${docType}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        userId = decoded.userId || decoded.sub || decoded.id;
      } catch {}
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf, application/json, */*',
    };

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;
    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Content-Type: application/json" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger} \\n  -d '${JSON.stringify(payload)}'`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      `%c🚀 [BATCH PRINT: ${format.toUpperCase()}] REQUEST cURL (Swagger):`,
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      `%c🚀 [BATCH PRINT: ${format.toUpperCase()}] REQUEST cURL (Local Proxy):`,
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Payload:', payload);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(url, payload, {
        headers,
        responseType: 'blob',
        timeout: 1200000, // 20 minutes timeout for heavy batch PDF generation
      });
    } catch (err: any) {
      console.log(
        '%c===================================================',
        'color: #ef4444; font-weight: bold;'
      );
      console.log(
        `%c❌ [BATCH PRINT: ${format.toUpperCase()}] REQUEST FAILED:`,
        'color: #ef4444; font-weight: bold; font-size: 13px;'
      );
      console.error('Status Code:', err?.response?.status, err?.response?.statusText);
      console.error('Response Headers:', err?.response?.headers);

      if (err?.response?.data instanceof Blob) {
        err.message = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
        console.error('Decoded Error Message:', err.message);
      } else {
        console.error('Error Response Data:', err?.response?.data || err?.message);
      }
      console.log(
        '%c===================================================',
        'color: #ef4444; font-weight: bold;'
      );
      throw err;
    }

    let fileName =
      format === 'thermal-4x6'
        ? `batch_print_thermal4x6_${Date.now()}.pdf`
        : `Batch_Print_${format}_${Date.now()}.pdf`;

    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );
    console.log(
      `%c📥 [BATCH PRINT: ${format.toUpperCase()}] COMPLETE RESPONSE DETAILS:`,
      'color: #059669; font-weight: bold; font-size: 13px;'
    );
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Blob Size (Bytes):', response.data?.size);
    console.log('Resolved Filename:', fileName);
    console.log(
      '%c===================================================',
      'color: #059669; font-weight: bold;'
    );

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    const isAttachment = contentDisposition
      ? String(contentDisposition).toLowerCase().includes('attachment')
      : false;

    if (format === 'thermal-4x6' || isAttachment) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
    } else {
      const pdfWindow = window.open(blobUrl, '_blank');
      if (!pdfWindow) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 10000);
      }
    }
  },

  // 13. Fetch Live Kiosk Queue Count
  // GET /courier/invoice/warehouse-dispatch/pending-count
  getWarehouseDispatchPendingCount: async (): Promise<number> => {
    const url = '/courier/invoice/warehouse-dispatch/pending-count';
    const response = await axiosInstance.get(url, {
      headers: { Accept: 'application/json' },
    });
    if (typeof response?.data === 'number') return response.data;
    if (typeof response?.data?.data === 'number') return response.data.data;
    if (response?.data?.count !== undefined) return Number(response.data.count);
    return 0;
  },

  // 14. Preview Orders in Kiosk Queue
  // GET /courier/invoice/warehouse-dispatch/preview
  getWarehouseDispatchPreview: async (): Promise<WarehouseDispatchQueueItem[]> => {
    const url = '/courier/invoice/warehouse-dispatch/preview';
    const response = await axiosInstance.get(url, {
      headers: { Accept: 'application/json, */*' },
    });
    let items: any[] = [];
    if (Array.isArray(response?.data)) {
      items = response.data;
    } else if (Array.isArray(response?.data?.data)) {
      items = response.data.data;
    } else if (typeof response?.data === 'string') {
      try {
        const parsed = JSON.parse(response.data);
        items = Array.isArray(parsed) ? parsed : parsed?.data || [];
      } catch {
        items = parseNdjson(response.data);
      }
    }
    return items;
  },

  // 15. Scan & Print Single Kiosk Order (merged 2 pages: Packing Slip + 4x6 Thermal Shipping Invoice)
  // POST /courier/invoice/print/single/warehouse-dispatch?identifier={identifier}&docType={docType}
  printWarehouseDispatchSingle: async (
    identifier: string,
    docType: InvoiceDocType = 'invoice'
  ): Promise<{ blobUrl: string; fileName: string }> => {
    const cleanIdentifier = identifier.trim();
    const url = `/courier/invoice/print/single/warehouse-dispatch?identifier=${encodeURIComponent(cleanIdentifier)}&docType=${docType}`;

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        userId = decoded.userId || decoded.sub || decoded.id;
      } catch {}
    }

    const headers: Record<string, string> = {
      Accept: 'application/pdf, application/json, */*',
    };

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger}`;
    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger}`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      '%c🚀 [WAREHOUSE DISPATCH PRINT] REQUEST cURL (Swagger):',
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      '%c🚀 [WAREHOUSE DISPATCH PRINT] REQUEST cURL (Local Proxy):',
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Identifier:', cleanIdentifier, 'DocType:', docType);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(
        url,
        {},
        {
          headers,
          responseType: 'blob',
          timeout: 300000, // 5 minutes timeout for single dispatch print
        }
      );
    } catch (err: any) {
      let errorMsg = 'Failed to print dispatch invoice';
      if (err?.response?.data instanceof Blob) {
        errorMsg = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      } else if (err?.message) {
        errorMsg = err.message;
      }
      throw new Error(errorMsg);
    }

    let fileName = `Dispatch_${cleanIdentifier}_${Date.now()}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    return { blobUrl, fileName };
  },

  // 16. Single Order Print (All Formats)
  // POST /courier/invoice/print/single/normal?identifier={identifier}&format={format}&docType={docType}
  printSingleOrderNormal: async (
    identifier: string,
    format: InvoicePrintLayoutFormat = 'thermal-4x6',
    docType: InvoiceDocType = 'invoice'
  ): Promise<{ blobUrl: string; fileName: string }> => {
    const cleanIdentifier = identifier.trim();
    const url = `/courier/invoice/print/single/normal?identifier=${encodeURIComponent(cleanIdentifier)}&format=${format}&docType=${docType}`;

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const decoded = JSON.parse(atob(token.split('.')[1]));
        userId = decoded.userId || decoded.sub || decoded.id;
      } catch {}
    }

    const headers: Record<string, string> = {
      Accept: 'application/pdf, application/json, */*',
    };

    const authHeaderSwagger = token
      ? ` \\n  -H "Authorization: Bearer ${token}"`
      : ' \\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X POST "https://v2.lakeetech.com${url}" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger}`;
    const localCurl = `curl -X POST "${origin}/api/proxy${url}" \\n  -H "Accept: application/pdf, application/json, */*"${authHeaderSwagger}`;

    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );
    console.log(
      '%c🚀 [SINGLE ORDER PRINT] REQUEST cURL (Swagger):',
      'color: #2563eb; font-weight: bold; font-size: 13px;'
    );
    console.log(swaggerCurl);
    console.log(
      '%c🚀 [SINGLE ORDER PRINT] REQUEST cURL (Local Proxy):',
      'color: #0284c7; font-weight: bold; font-size: 12px;'
    );
    console.log(localCurl);
    console.log('Identifier:', cleanIdentifier, 'Format:', format, 'DocType:', docType);
    console.log(
      '%c===================================================',
      'color: #2563eb; font-weight: bold;'
    );

    let response;
    try {
      response = await axiosInstance.post(
        url,
        {},
        {
          headers,
          responseType: 'blob',
          timeout: 300000, // 5 minutes timeout for single dispatch print
        }
      );
    } catch (err: any) {
      let errorMsg = 'Failed to print single order invoice';
      if (err?.response?.data instanceof Blob) {
        errorMsg = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      } else if (err?.message) {
        errorMsg = err.message;
      }
      throw new Error(errorMsg);
    }

    let fileName = `SingleOrder_${format}_${cleanIdentifier}_${Date.now()}.pdf`;
    const contentDisposition = response.headers?.['content-disposition'];
    if (contentDisposition) {
      const filenameMatch = String(contentDisposition).match(/filename="?([^";]+)"?/i);
      if (filenameMatch && filenameMatch[1]) {
        fileName = filenameMatch[1].replace(/['"]/g, '').trim();
      }
    }

    const contentTypeHeader = response.headers?.['content-type'];
    const contentType = contentTypeHeader ? String(contentTypeHeader) : 'application/pdf';
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);

    return { blobUrl, fileName };
  },

  // 14. Fetch Pending Single Reship Invoices (eligible for printing)
  // GET /courier/invoice/single-reship/pending (?clientId=...)
  getSingleReshipPending: async (
    clientId?: number | string | null
  ): Promise<SingleReshipInvoiceItem[]> => {
    const hasClient =
      clientId !== undefined &&
      clientId !== null &&
      String(clientId).trim() !== '' &&
      String(clientId).toUpperCase() !== 'ALL';
    const query = hasClient ? `?clientId=${encodeURIComponent(String(clientId).trim())}` : '';
    const url = `/courier/invoice/single-reship/pending${query}`;

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return parseNdjson<SingleReshipInvoiceItem>(response.data);
  },

  // 15. Fetch Single Reship Preorder Invoices (view-only, no print action)
  // GET /courier/invoice/single-reship/preorders (?clientId=...)
  getSingleReshipPreorders: async (
    clientId?: number | string | null
  ): Promise<SingleReshipInvoiceItem[]> => {
    const hasClient =
      clientId !== undefined &&
      clientId !== null &&
      String(clientId).trim() !== '' &&
      String(clientId).toUpperCase() !== 'ALL';
    const query = hasClient ? `?clientId=${encodeURIComponent(String(clientId).trim())}` : '';
    const url = `/courier/invoice/single-reship/preorders${query}`;

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return parseNdjson<SingleReshipInvoiceItem>(response.data);
  },

  // 16. Print Batch Single Reship Invoices (for multiple selected execution IDs)
  // POST /courier/invoice/print/single-reship/batch?format={format}&docType={docType}
  printBatchReshipInvoices: async (
    executionIds: number[],
    format: InvoicePrintLayoutFormat = '1x1',
    docType: InvoiceDocType = 'challan'
  ): Promise<Blob> => {
    const cleanIds = Array.from(
      new Set(executionIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
    );
    const url = `/courier/invoice/print/single-reship/batch?format=${encodeURIComponent(
      format
    )}&docType=${encodeURIComponent(docType)}`;
    const payloadStr = JSON.stringify(cleanIds);

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token
      ? ` \\\n  -H 'Authorization: Bearer ${token}'`
      : ` \\\n  -H 'Authorization: Bearer <TOKEN>'`;

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/pdf' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/pdf' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${payloadStr}'`;

    console.group(
      `%c🚀 [Print Batch Single Reship] REQUEST cURL [POST] ${url}`,
      'color: #3b82f6; font-weight: bold; font-size: 13px;'
    );
    console.log('%cDirect Backend cURL (Swagger / Production):', 'color: #2563eb; font-weight: bold;');
    console.log(swaggerCurl);
    console.log('%cLocal Proxy cURL:', 'color: #0284c7; font-weight: bold;');
    console.log(localCurl);
    console.log('Execution IDs:', cleanIds);
    console.groupEnd();

    try {
      const response = await axiosInstance.post(url, cleanIds, {
        headers: {
          Accept: 'application/pdf',
          'Content-Type': 'application/json',
        },
        responseType: 'blob',
        timeout: 1200000,
      });

      const cType = String(response.headers?.['content-type'] || '');
      if (
        response.data instanceof Blob &&
        (response.data.type?.includes('application/json') || cType.includes('application/json'))
      ) {
        const msg = await decodeBlobErrorMessage(response.data, response.status);
        throw new Error(msg || 'Server error while generating batch reship PDF');
      }

      return response.data;
    } catch (err: any) {
      if (err?.response?.data instanceof Blob) {
        const msg = await decodeBlobErrorMessage(err.response.data, err?.response?.status);
        throw new Error(msg);
      }
      throw err;
    }
  },
};

export const buildReprintPayloadFromValidItems = (
  items: ValidReprintItem[]
): ReprintRequestPayload => {
  const values = items.map((i) => i.identifier);
  const matchedTypes = Array.from(new Set(items.map((i) => i.matchedBy).filter(Boolean)));
  const primaryType =
    matchedTypes.length === 1 ? matchedTypes[0] : matchedTypes[0] || 'AWB_NO';

  const packRefNos = Array.from(
    new Set(items.map((i) => i.packRefNo || i.pack_ref_no).filter(Boolean) as string[])
  );
  const awbNumbers = Array.from(
    new Set(
      items
        .map(
          (i) =>
            i.awbNumber || i.awbNo || i.awb_no || i.awb_number || i.courier_awb_no
        )
        .filter(Boolean) as string[]
    )
  );
  const executionRefNos = Array.from(
    new Set(
      items
        .map((i) => i.executionRefNo || i.execution_ref_no || i.execRefNo || i.exec_ref_no)
        .filter(Boolean) as string[]
    )
  );
  const orderRefNos = Array.from(
    new Set(items.map((i) => i.orderRefNo || i.order_ref_no).filter(Boolean) as string[])
  );
  const invoiceNumbers = Array.from(
    new Set(
      items.map((i) => i.invoiceNumber || i.invoice_number).filter(Boolean) as string[]
    )
  );
  const batchNos = Array.from(
    new Set(
      items
        .map(
          (i) =>
            i.batchNo ||
            i.batch_no ||
            i.orderBatchNo ||
            i.orderBatchNumber ||
            i.order_batch_no ||
            i.order_batch_number
        )
        .filter(Boolean) as string[]
    )
  );

  return {
    type: primaryType,
    values,
    identifiers: values,
    packRefNos: packRefNos.length ? packRefNos : undefined,
    awbNumbers: awbNumbers.length ? awbNumbers : undefined,
    executionRefNos: executionRefNos.length ? executionRefNos : undefined,
    orderRefNos: orderRefNos.length ? orderRefNos : undefined,
    invoiceNumbers: invoiceNumbers.length ? invoiceNumbers : undefined,
    batchNos: batchNos.length ? batchNos : undefined,
  };
};
