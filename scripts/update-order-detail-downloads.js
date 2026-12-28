const fs = require('fs');

// 1. Update batchOrder.service.ts
let serviceContent = fs.readFileSync('src/services/batchOrder.service.ts', 'utf8');
const isCrlf = serviceContent.includes('\r\n');
serviceContent = serviceContent.replace(/\r\n/g, '\n');

const oldServiceBlock = `  // 13. Download Multiple Selected Batches (Unified Excel)
  downloadMultipleBatches: async (batchIds: (number | string)[], type: string = 'ALL', defaultFileName?: string) => {
    try {
      const payload = {
        batchIds,
        type,
      };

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

      let fileName = defaultFileName || \`orders_download_\${Date.now()}.xlsx\`;
      const contentDisposition = response.headers?.['content-disposition'] ? String(response.headers['content-disposition']) : '';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/);
        if (filenameMatch && filenameMatch[1]) {
          fileName = filenameMatch[1];
        }
      }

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
    const response = await axiosInstance.post(
      '/order/batch/export/order-details',
      {
        batchIds,
        type,
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data; // { jobId: string, status: string, message?: string }
  },

  // 15. Poll Async Export Job Status
  getExportJobStatus: async (jobId: string) => {
    const response = await axiosInstance.get(\`/order/batch/export/job/\${jobId}\`);
    return response.data; // { jobId, status, totalRecords, processedRecords, progressPercentage, fileName }
  },

  // 16. Download Finalized Async Export File
  downloadExportFile: async (fileName: string) => {
    const response = await axiosInstance.get(\`/order/batch/download/file/\${fileName}\`, {
      responseType: 'blob',
    });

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
  },`;

const newServiceBlock = `  // 13. Download Multiple Selected Batches (Unified Excel)
  downloadMultipleBatches: async (batchIds: (number | string)[], type: string = 'ALL', defaultFileName?: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? \`  -H 'Authorization: Bearer \${token}' \\\\\n\` : "  -H 'Authorization: Bearer <TOKEN>' \\\\\n";
    const payload = {
      batchIds,
      type,
    };
    const initialFileName = defaultFileName || \`orders_download_\${Date.now()}.xlsx\`;

    const curlCommand = \`curl -X 'POST' \\\\\n  'https://v2.lakeetech.com/order/batch/download' \\\\\n  -H 'accept: */*' \\\\\n  -H 'Content-Type: application/json' \\\\\n\${authHeader}  -d '\${JSON.stringify(payload)}' \\\\\n  --output '\${initialFileName}'\`;

    console.group('%c📥 [BATCH ORDER DOWNLOAD] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/order/batch/download');
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'POST');
    console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log('\\n%c📋 cURL Download Command:', 'color: #10b981; font-weight: bold;');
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
      console.log('\\n%c📋 cURL Used:', 'color: #64748b;', curlCommand);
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
      console.log('\\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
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
    const authHeader = token ? \`  -H 'Authorization: Bearer \${token}' \\\\\n\` : "  -H 'Authorization: Bearer <TOKEN>' \\\\\n";
    const payload = {
      batchIds,
      type,
    };
    const curlCommand = \`curl -X 'POST' \\\\\n  'https://v2.lakeetech.com/order/batch/export/order-details' \\\\\n  -H 'accept: application/json' \\\\\n  -H 'Content-Type: application/json' \\\\\n\${authHeader}  -d '\${JSON.stringify(payload)}'\`;

    console.group('%c🚀 [ASYNC EXPORT INITIATE] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', 'https://v2.lakeetech.com/order/batch/export/order-details');
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', 'POST');
    console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log('\\n%c📋 cURL Command:', 'color: #10b981; font-weight: bold;');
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
      console.log('\\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      throw err;
    }
  },

  // 15. Poll Async Export Job Status
  getExportJobStatus: async (jobId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? \`  -H 'Authorization: Bearer \${token}'\` : "  -H 'Authorization: Bearer <TOKEN>'";
    const curlCommand = \`curl -X 'GET' \\\\\n  'https://v2.lakeetech.com/order/batch/export/job/\${jobId}' \\\\\n  -H 'accept: application/json' \\\\\n\${authHeader}\`;

    try {
      const response = await axiosInstance.get(\`/order/batch/export/job/\${jobId}\`);
      console.group('%c🔄 [ASYNC EXPORT JOB STATUS] Polling Job: ' + jobId, 'color: #6366f1; font-weight: bold;');
      console.log('%cPoll Status:', 'color: #6366f1;', response.data?.status || 'UNKNOWN');
      console.log('%cProgress Percentage:', 'color: #0ea5e9;', (response.data?.progressPercentage ?? 0) + '%');
      console.log('%cProcessed Records:', 'color: #64748b;', response.data?.processedRecords ?? 0, '/', response.data?.totalRecords ?? 0);
      console.log('%cFinal File Name:', 'color: #10b981;', response.data?.fileName || 'Pending');
      console.log('\\n%c📋 cURL Poll Command:', 'color: #10b981; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      return response.data;
    } catch (err: any) {
      console.group('%c⚠️ [ASYNC EXPORT JOB STATUS] Poll Error', 'color: #f59e0b; font-weight: bold;');
      console.log('%cError:', 'color: #ef4444;', err.response?.data || err.message);
      console.log('\\n%c📋 cURL Poll Command:', 'color: #10b981;', curlCommand);
      console.groupEnd();
      throw err;
    }
  },

  // 16. Download Finalized Async Export File
  downloadExportFile: async (fileName: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? \`  -H 'Authorization: Bearer \${token}' \\\\\n\` : "  -H 'Authorization: Bearer <TOKEN>' \\\\\n";
    const curlCommand = \`curl -X 'GET' \\\\\n  'https://v2.lakeetech.com/order/batch/download/file/\${fileName}' \\\\\n  -H 'accept: */*' \\\\\n\${authHeader}  --output '\${fileName}'\`;

    console.group('%c📥 [ASYNC EXPORT FILE DOWNLOAD] Request & cURL', 'color: #10b981; font-weight: bold; font-size: 13px;');
    console.log('%cFile Name:', 'color: #0ea5e9; font-weight: bold;', fileName);
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', \`https://v2.lakeetech.com/order/batch/download/file/\${fileName}\`);
    console.log('\\n%c📋 cURL Download Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCommand);
    console.groupEnd();

    try {
      const response = await axiosInstance.get(\`/order/batch/download/file/\${fileName}\`, {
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
      console.log('\\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCommand);
      console.groupEnd();
      throw err;
    }
  },`;

if (!serviceContent.includes(oldServiceBlock)) {
  console.error('oldServiceBlock not found in batchOrder.service.ts!');
  process.exit(1);
}

serviceContent = serviceContent.replace(oldServiceBlock, newServiceBlock);
if (isCrlf) serviceContent = serviceContent.replace(/\n/g, '\r\n');
fs.writeFileSync('src/services/batchOrder.service.ts', serviceContent, 'utf8');
console.log('Successfully updated batchOrder.service.ts with download cURL logging!');

// 2. Update OrderDetailReportClient.tsx
let clientContent = fs.readFileSync('src/app/admin/orders/reports/order-detail/components/OrderDetailReportClient.tsx', 'utf8');
const isClientCrlf = clientContent.includes('\r\n');
clientContent = clientContent.replace(/\r\n/g, '\n');

// Add console group in handleDownloadSingleCount
const oldSingleDownload = `    setDownloadingKey(key);
    try {
      await batchOrderService.downloadBatchOrders(batchId, type, batchNo);
      toast.success(\`Downloaded \${keySuffix === 'PASS_WARN' ? 'Pass & Warning' : type} orders for batch \${batchNo || batchId}\`);
    } catch (err: any) {
      console.error('Failed to download batch orders:', err);
      toast.error(err?.message || 'Failed to download batch file');
    } finally {
      setDownloadingKey(null);
    }`;

const newSingleDownload = `    setDownloadingKey(key);
    console.group('%c📊 [ORDER DETAIL REPORT] Single Count Download Clicked', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('Batch ID:', batchId);
    console.log('Batch No:', batchNo);
    console.log('Filter Count Type:', type);
    console.log('Key Suffix:', keySuffix);
    console.groupEnd();

    try {
      await batchOrderService.downloadBatchOrders(batchId, type, batchNo);
      toast.success(\`Downloaded \${keySuffix === 'PASS_WARN' ? 'Pass & Warning' : type} orders for batch \${batchNo || batchId}\`);
    } catch (err: any) {
      console.error('Failed to download batch orders:', err);
      toast.error(err?.message || 'Failed to download batch file');
    } finally {
      setDownloadingKey(null);
    }`;

if (!clientContent.includes(oldSingleDownload)) {
  console.error('oldSingleDownload not found in OrderDetailReportClient.tsx!');
  process.exit(1);
}
clientContent = clientContent.replace(oldSingleDownload, newSingleDownload);

// Add console group in handleSynchronousDownload
const oldSyncDownload = `    setIsDownloadingSync(true);
    try {
      await batchOrderService.downloadMultipleBatches(selectedBatchIds, filterRowType);
      toast.success(\`Successfully downloaded \${selectedBatchIds.length} selected batch report(s).\`);
    } catch (err) {
      console.error('Synchronous download error:', err);
      toast.error('Failed to download batch report Excel file.');
    } finally {
      setIsDownloadingSync(false);
    }`;

const newSyncDownload = `    setIsDownloadingSync(true);
    console.group('%c📊 [ORDER DETAIL REPORT] Bulk Download Selected Clicked', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('Selected Batches count:', selectedBatchIds.length);
    console.log('Selected Batch IDs:', selectedBatchIds);
    console.log('Filter Row Type:', filterRowType);
    console.groupEnd();

    try {
      await batchOrderService.downloadMultipleBatches(selectedBatchIds, filterRowType);
      toast.success(\`Successfully downloaded \${selectedBatchIds.length} selected batch report(s).\`);
    } catch (err) {
      console.error('Synchronous download error:', err);
      toast.error('Failed to download batch report Excel file.');
    } finally {
      setIsDownloadingSync(false);
    }`;

if (!clientContent.includes(oldSyncDownload)) {
  console.error('oldSyncDownload not found in OrderDetailReportClient.tsx!');
  process.exit(1);
}
clientContent = clientContent.replace(oldSyncDownload, newSyncDownload);

// Add console group in handleAsyncExport
const oldAsyncExport = `    try {
      const res = await batchOrderService.initiateExportJob(selectedBatchIds, 'PASS');
      const jobId = res?.jobId || res?.data?.jobId;
      if (!jobId) {
        throw new Error(res?.message || 'Failed to initiate export job.');
      }

      setAsyncExportJobId(jobId);
    } catch (err: any) {
      console.error('Async export initiation error:', err);
      toast.error(err.message || 'Failed to initiate large dataset export job.');
    }`;

const newAsyncExport = `    console.group('%c📊 [ORDER DETAIL REPORT] Order Details Report Download (Async Export) Clicked', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('Selected Batches count:', selectedBatchIds.length);
    console.log('Selected Batch IDs:', selectedBatchIds);
    console.log('Export Type:', 'PASS');
    console.groupEnd();

    try {
      const res = await batchOrderService.initiateExportJob(selectedBatchIds, 'PASS');
      const jobId = res?.jobId || res?.data?.jobId;
      if (!jobId) {
        throw new Error(res?.message || 'Failed to initiate export job.');
      }

      setAsyncExportJobId(jobId);
    } catch (err: any) {
      console.error('Async export initiation error:', err);
      toast.error(err.message || 'Failed to initiate large dataset export job.');
    }`;

if (!clientContent.includes(oldAsyncExport)) {
  console.error('oldAsyncExport not found in OrderDetailReportClient.tsx!');
  process.exit(1);
}
clientContent = clientContent.replace(oldAsyncExport, newAsyncExport);

if (isClientCrlf) clientContent = clientContent.replace(/\n/g, '\r\n');
fs.writeFileSync('src/app/admin/orders/reports/order-detail/components/OrderDetailReportClient.tsx', clientContent, 'utf8');
console.log('Successfully updated OrderDetailReportClient.tsx with action logging!');
