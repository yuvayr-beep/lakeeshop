import axiosInstance from '@/lib/axios';
import {
  ParentOrderDto,
  ParentOrderUpdateRequest,
  ChildOrderDto,
  ChildOrderUpdateRequest,
  OrderEditTemplateRequestDto,
  OrderBulkUpdateStreamItem,
  PoUploadResponseData,
  PoUploadPreviewRow,
} from '@/types/orderEdit';

export const orderEditService = {
  /**
   * 1. GET /order/parent-orders/edit-fields
   * Retrieves the 37 dynamic editable fields
   */
  getEditableFields: async (): Promise<string[]> => {
    try {
      const response = await axiosInstance.get('/order/parent-orders/edit-fields');
      const data = response.data;
      if (Array.isArray(data)) return data;
      if (data?.data && Array.isArray(data.data)) return data.data;
      return [];
    } catch (err) {
      console.error('Failed to fetch editable fields from API, using fallback list:', err);
      return [
        'PO Number',
        'Order Date',
        'Order Date Time',
        'Customer First Name',
        'Customer Last Name',
        'Mobile',
        'Alternate Mobile',
        'Email',
        'Address Line 1',
        'Address Line 2',
        'Address Line 3',
        'Address Line 4',
        'Landmark',
        'City',
        'State',
        'Pincode',
        'Redemption Point',
        'Redemption Amount',
        'Product Code',
        'Product Name',
        'Quantity',
        'Client Unit Price',
        'Client Unit Courier Price',
        'Lakee Unit Price',
        'Lakee Unit Courier Price',
        'Commission Percentage',
        'Discount Percentage',
        'Taxable Amount',
        'Tax Amount',
        'Total Amount',
        'HSN Code',
        'Tax Percentage',
        'Predefined Cost',
        'Invoice Number',
        'Invoice Date',
        'Is External',
        'Is Adhoc',
      ];
    }
  },

  /**
   * 2. POST /order/parent-orders/edit-template
   * Downloads dynamic Excel spreadsheet pre-populated with active order data
   */
  downloadEditTemplate: async (payload: OrderEditTemplateRequestDto): Promise<void> => {
    const response = await axiosInstance.post('/order/parent-orders/edit-template', payload, {
      responseType: 'blob',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `order_edit_template_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 3. POST /order/parent-orders/edit-upload
   * Uploads edited Excel file and processes streaming NDJSON response
   */
  uploadEditedExcel: async (
    file: File,
    onRow?: (item: OrderBulkUpdateStreamItem) => void
  ): Promise<{ total: number; passed: number; failed: number; results: OrderBulkUpdateStreamItem[] }> => {
    const formData = new FormData();
    formData.append('file', file);

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : '';
    const headers: Record<string, string> = {
      Accept: 'application/x-ndjson, application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch('/api/proxy/order/parent-orders/edit-upload', {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Upload failed (${response.status}): ${errorText || response.statusText}`);
    }

    const results: OrderBulkUpdateStreamItem[] = [];
    let passed = 0;
    let failed = 0;

    const reader = response.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const item: OrderBulkUpdateStreamItem = JSON.parse(trimmed);
            results.push(item);
            if (item.success) passed++;
            else failed++;
            if (onRow) onRow(item);
          } catch (e) {
            console.warn('Skipping unparseable NDJSON line:', trimmed);
          }
        }
      }

      if (buffer.trim()) {
        try {
          const item: OrderBulkUpdateStreamItem = JSON.parse(buffer.trim());
          results.push(item);
          if (item.success) passed++;
          else failed++;
          if (onRow) onRow(item);
        } catch {}
      }
    }

    return { total: results.length, passed, failed, results };
  },

  /**
   * 4. GET /order/parent-orders/{id}
   * Fetches parent order details to pre-fill edit form
   */
  getParentOrder: async (id: number | string): Promise<ParentOrderDto> => {
    const response = await axiosInstance.get(`/order/parent-orders/${id}`);
    const data = response.data;
    return data?.data || data;
  },

  /**
   * 5. PUT /order/parent-orders/{id}
   * Updates parent order details (customer, address 1-4, city, pincode, PO)
   */
  updateParentOrder: async (id: number | string, data: ParentOrderUpdateRequest): Promise<any> => {
    const response = await axiosInstance.put(`/order/parent-orders/${id}`, data);
    return response.data;
  },

  /**
   * 6. GET /order/child-orders/parent/{parentOrderId}
   * Fetches line items / child orders associated with parent order
   */
  getChildOrdersByParent: async (parentOrderId: number | string): Promise<ChildOrderDto[]> => {
    const response = await axiosInstance.get(`/order/child-orders/parent/${parentOrderId}`, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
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
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {}
      }

      const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
      const items: ChildOrderDto[] = [];
      for (const line of lines) {
        try {
          items.push(JSON.parse(line));
        } catch {}
      }
      return items;
    }

    return [];
  },

  /**
   * 7. PUT /order/child-orders/{id}
   * Updates child order line item (quantity, client SKU, client product name, prices)
   */
  updateChildOrder: async (id: number | string, data: ChildOrderUpdateRequest): Promise<any> => {
    const response = await axiosInstance.put(`/order/child-orders/${id}`, data);
    return response.data;
  },

  /**
   * 8. Search / List Orders (For Table in Single Order Edit Tab)
   * Matches legacy OrderDetails.php parameters:
   * - Client (CltName)
   * - Source Order No (SourceOdrNo / clientOrderNo)
   * - Order Ref No (OrderRefNo / orderRefNo)
   */
  searchOrders: async (params?: {
    clientId?: string | number;
    clientOrderNo?: string;
    orderRefNo?: string;
    page?: number;
    size?: number;
  }): Promise<{ items: any[]; total: number }> => {
    const ref = params?.orderRefNo?.trim();
    const sourceNo = params?.clientOrderNo?.trim();

    // 1. If an Order Reference Number or Source Order Number is provided, use status-check and lookup-details
    if (ref || sourceNo) {
      const targetQuery = ref || sourceNo || '';
      try {
        const [statusPromise, lookupPromise] = await Promise.allSettled([
          axiosInstance.post('/order/executions/status-check', [targetQuery], {
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/x-ndjson, application/json, */*',
            },
            responseType: 'text',
            transformResponse: [(data) => data],
          }),
          axiosInstance.get(`/order/execution/lookup-details?identifier=${encodeURIComponent(targetQuery)}`),
        ]);

        let lookupData: any = null;
        if (lookupPromise.status === 'fulfilled') {
          const lData = lookupPromise.value.data?.data || lookupPromise.value.data;
          if (
            lData &&
            typeof lData === 'object' &&
            (lData.execution_id || lData.parent_order_id || lData.shipment_address_line1 || lData.order_ref_no)
          ) {
            lookupData = lData;
          }
        }

        const items: any[] = [];
        if (statusPromise.status === 'fulfilled') {
          const raw = statusPromise.value.data;
          if (typeof raw === 'string') {
            const trimmed = raw.trim();
            if (trimmed.startsWith('[') || (trimmed.startsWith('{') && !trimmed.includes('\n'))) {
              try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) items.push(...parsed);
                else if (parsed && Array.isArray(parsed.data)) items.push(...parsed.data);
                else if (parsed && typeof parsed === 'object') items.push(parsed);
              } catch {}
            } else {
              trimmed.split(/\r?\n/).forEach((line) => {
                const l = line.trim();
                if (l) {
                  try {
                    const parsed = JSON.parse(l);
                    if (Array.isArray(parsed)) items.push(...parsed);
                    else if (parsed && typeof parsed === 'object') items.push(parsed);
                  } catch {}
                }
              });
            }
          } else if (Array.isArray(raw)) {
            items.push(...raw);
          } else if (raw && typeof raw === 'object') {
            if (Array.isArray((raw as any).data)) items.push(...(raw as any).data);
            else items.push(raw);
          }
        }

        // Filter matched items to ensure they contain the search term
        const queryLower = targetQuery.toLowerCase();
        let matched = items.filter((item) => {
          const oRef = String(item.orderRefNo || item.executionRefNo || item.matchedValue || item.vorOrdRefNo || '').toLowerCase();
          const cNo = String(item.clientOrderNo || item.sourceOrderNo || item.vorCONum || '').toLowerCase();
          const execId = String(item.executionId || item.id || '');
          return oRef.includes(queryLower) || cNo.includes(queryLower) || execId.includes(queryLower);
        });

        // Enrich items with lookupData or individual lookups if address lines / parentOrderId are missing
        if (matched.length > 0) {
          const enrichedMatched = await Promise.all(
            matched.map(async (item) => {
              // Merge lookupData if available and matching
              let enriched = { ...item };
              if (lookupData) {
                enriched = {
                  ...enriched,
                  parentOrderId: lookupData.parent_order_id || lookupData.parentOrderId || item.parentOrderId,
                  parent_order_id: lookupData.parent_order_id,
                  childOrderId: lookupData.child_order_id || lookupData.childOrderId || item.childOrderId,
                  child_order_id: lookupData.child_order_id,
                  executionId: lookupData.execution_id || item.executionId,
                  addressLine1: lookupData.shipment_address_line1 || lookupData.addressLine1 || item.addressLine1 || '',
                  addressLine2: lookupData.shipment_address_line2 || lookupData.addressLine2 || item.addressLine2 || '',
                  addressLine3: lookupData.shipment_address_line3 || lookupData.addressLine3 || item.addressLine3 || '',
                  addressLine4: lookupData.shipment_address_line4 || lookupData.addressLine4 || item.addressLine4 || '',
                  shipment_address_line1: lookupData.shipment_address_line1 || '',
                  shipment_address_line2: lookupData.shipment_address_line2 || '',
                  shipment_address_line3: lookupData.shipment_address_line3 || '',
                  shipment_address_line4: lookupData.shipment_address_line4 || '',
                  pincode: lookupData.zip || lookupData.pincode || item.pincode,
                  city: lookupData.city || item.city,
                  state: lookupData.state || item.state,
                  mobile: lookupData.mobile || item.mobile,
                  email: lookupData.email || item.email,
                  customerFirstName: lookupData.person_to_deliver || item.customerFirstName,
                  productCode: lookupData.product_code || item.productCode,
                  productName: lookupData.product_name || item.productName,
                  quantity: lookupData.order_qty || lookupData.pack_qty || item.quantity,
                  poNumber: lookupData.po_number || item.poNumber,
                };
              }

              // If address is still missing, attempt direct execution lookup for this specific order ref
              if (!enriched.addressLine1 && !enriched.shipment_address_line1) {
                const subRef = enriched.executionRefNo || enriched.orderRefNo || enriched.clientOrderNo;
                if (subRef) {
                  try {
                    const subRes = await axiosInstance.get(
                      `/order/execution/lookup-details?identifier=${encodeURIComponent(subRef)}`
                    );
                    const subData = subRes.data?.data || subRes.data;
                    if (subData && typeof subData === 'object') {
                      enriched = {
                        ...enriched,
                        parentOrderId: subData.parent_order_id || subData.parentOrderId || enriched.parentOrderId,
                        parent_order_id: subData.parent_order_id,
                        childOrderId: subData.child_order_id || subData.childOrderId || enriched.childOrderId,
                        child_order_id: subData.child_order_id,
                        addressLine1: subData.shipment_address_line1 || '',
                        addressLine2: subData.shipment_address_line2 || '',
                        addressLine3: subData.shipment_address_line3 || '',
                        addressLine4: subData.shipment_address_line4 || '',
                        shipment_address_line1: subData.shipment_address_line1 || '',
                        shipment_address_line2: subData.shipment_address_line2 || '',
                        shipment_address_line3: subData.shipment_address_line3 || '',
                        shipment_address_line4: subData.shipment_address_line4 || '',
                        pincode: subData.zip || subData.pincode || enriched.pincode,
                        city: subData.city || enriched.city,
                        state: subData.state || enriched.state,
                      };
                    }
                  } catch {}
                }
              }

              return enriched;
            })
          );

          return { items: enrichedMatched, total: enrichedMatched.length };
        }

        // If status-check returned nothing but lookupData found a valid record, return it!
        if (lookupData) {
          const lookupMapped = [{
            ...lookupData,
            orderRefNo: lookupData.order_ref_no || targetQuery,
            executionRefNo: lookupData.execution_ref_no || targetQuery,
            clientOrderNo: lookupData.client_order_no || 'N/A',
            clientName: lookupData.client_name || 'Client',
            customerFirstName: lookupData.person_to_deliver || 'Customer',
            parentOrderId: lookupData.parent_order_id,
            parent_order_id: lookupData.parent_order_id,
            childOrderId: lookupData.child_order_id,
            child_order_id: lookupData.child_order_id,
            executionId: lookupData.execution_id,
            addressLine1: lookupData.shipment_address_line1 || '',
            addressLine2: lookupData.shipment_address_line2 || '',
            addressLine3: lookupData.shipment_address_line3 || '',
            addressLine4: lookupData.shipment_address_line4 || '',
            shipment_address_line1: lookupData.shipment_address_line1 || '',
            shipment_address_line2: lookupData.shipment_address_line2 || '',
            shipment_address_line3: lookupData.shipment_address_line3 || '',
            shipment_address_line4: lookupData.shipment_address_line4 || '',
            pincode: lookupData.zip || '',
            city: lookupData.city || '',
            state: lookupData.state || 'Maharashtra',
            mobile: lookupData.mobile || '',
            email: lookupData.email || '',
            productCode: lookupData.product_code || '',
            productName: lookupData.product_name || '',
            quantity: lookupData.order_qty || 1,
            poNumber: lookupData.po_number || '',
          }];
          return { items: lookupMapped, total: 1 };
        }
      } catch (err) {
        console.warn('status-check and lookup-details combined search failed:', err);
      }
    }

    // 2. Query parent-orders with filters
    const queryParams: Record<string, any> = {
      page: params?.page || 0,
      size: params?.size || 50,
    };

    if (params?.clientId && String(params.clientId) !== 'ALL' && String(params.clientId).trim() !== '') {
      queryParams.clientId = params.clientId;
    }
    if (sourceNo) queryParams.clientOrderNo = sourceNo;
    if (ref) queryParams.orderRefNo = ref;

    try {
      const response = await axiosInstance.get('/order/parent-orders', {
        params: queryParams,
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
        },
        transformResponse: [(data) => data],
      });

      const raw = response.data;
      let records: any[] = [];

      if (typeof raw === 'object' && Array.isArray(raw)) {
        records = raw;
      } else if (typeof raw === 'object' && (raw as any)?.data && Array.isArray((raw as any).data)) {
        records = (raw as any).data;
      } else if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            records = JSON.parse(trimmed);
          } catch {}
        } else {
          const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
          for (const line of lines) {
            try {
              records.push(JSON.parse(line));
            } catch {}
          }
        }
      }

      // CRITICAL: If ref or sourceNo was specified, STRICTLY FILTER records so we NEVER return all 3270 orders
      if (ref) {
        const q = ref.toLowerCase();
        records = records.filter((item) => {
          const oRef = String(item.orderRefNo || item.vorOrdRefNo || item.executionRefNo || '').toLowerCase();
          const cNo = String(item.clientOrderNo || item.vorCONum || '').toLowerCase();
          const id = String(item.id || item.executionId || '');
          return oRef.includes(q) || cNo.includes(q) || id.includes(q);
        });
      }

      if (sourceNo) {
        const q = sourceNo.toLowerCase();
        records = records.filter((item) => {
          const cNo = String(item.clientOrderNo || item.vorCONum || '').toLowerCase();
          const oRef = String(item.orderRefNo || item.vorOrdRefNo || '').toLowerCase();
          return cNo.includes(q) || oRef.includes(q);
        });
      }

      return { items: records, total: records.length };
    } catch (err) {
      console.warn('GET /order/parent-orders search failed:', err);
      return { items: [], total: 0 };
    }
  },

  /**
   * 9. Quick Lookup Order by Reference, Execution ID, or Source Order No
   * Prioritizes /order/execution/lookup-details so complete delivery address and parent_order_id are obtained
   */
  lookupOrder: async (identifier: string): Promise<any | null> => {
    const clean = identifier.trim();
    if (!clean) return null;

    // 1. Try lookup-details endpoint first (provides shipment_address_line1-4 and parent_order_id)
    try {
      const res = await axiosInstance.get(`/order/execution/lookup-details?identifier=${encodeURIComponent(clean)}`);
      const data = res.data?.data || res.data;
      if (
        data &&
        typeof data === 'object' &&
        (data.execution_id || data.parent_order_id || data.shipment_address_line1 || data.order_ref_no)
      ) {
        return data;
      }
    } catch {}

    // 2. Fallback to status-check endpoint
    try {
      const response = await axiosInstance.post('/order/executions/status-check', [clean], {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const raw = response.data;
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed[0];
            if (parsed && typeof parsed === 'object') return parsed;
          } catch {}
        }
      } else if (Array.isArray(raw) && raw.length > 0) {
        return raw[0];
      } else if (raw && typeof raw === 'object') {
        return raw;
      }
    } catch {}

    return null;
  },

  /**
   * Explicit execution lookup returning shipment address lines & parent_order_id
   */
  getOrderLookupDetails: async (identifier: string): Promise<any | null> => {
    const clean = identifier.trim();
    if (!clean) return null;
    try {
      const res = await axiosInstance.get(`/order/execution/lookup-details?identifier=${encodeURIComponent(clean)}`);
      return res.data?.data || res.data || null;
    } catch (err) {
      console.warn('lookup-details failed:', err);
      return null;
    }
  },

  /**
   * Fetch parent order by orderRefNo directly from parent-orders endpoint
   */
  getParentOrderByRef: async (orderRefNo: string): Promise<ParentOrderDto | null> => {
    const clean = orderRefNo.trim();
    if (!clean) return null;
    try {
      const res = await axiosInstance.get('/order/parent-orders', {
        params: { orderRefNo: clean, page: 0, size: 5 },
      });
      const data = res.data?.data || res.data;
      const items = Array.isArray(data) ? data : data?.content || [];
      return items[0] || null;
    } catch (err) {
      return null;
    }
  },

  /**
   * Batch status check for multiple identifiers using /order/executions/status-check
   */
  batchStatusCheck: async (identifiers: string[]): Promise<any[]> => {
    const cleanList = Array.from(
      new Set(
        identifiers
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      )
    );
    if (cleanList.length === 0) return [];

    const chunkSize = 100;
    const results: any[] = [];

    for (let i = 0; i < cleanList.length; i += chunkSize) {
      const chunk = cleanList.slice(i, i + chunkSize);
      const response = await axiosInstance.post('/order/executions/status-check', chunk, {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson, application/json, */*',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });

      const raw = response.data;
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed.startsWith('[')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) results.push(...parsed);
          } catch {}
        } else if (trimmed.startsWith('{') && trimmed.endsWith('}') && !trimmed.includes('\n')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed?.data)) results.push(...parsed.data);
            else if (parsed && typeof parsed === 'object') results.push(parsed);
          } catch {}
        } else {
          trimmed.split(/\r?\n/).forEach((line) => {
            const l = line.trim();
            if (!l) return;
            try {
              const parsed = JSON.parse(l);
              if (Array.isArray(parsed)) results.push(...parsed);
              else if (Array.isArray(parsed?.data)) results.push(...parsed.data);
              else if (parsed && typeof parsed === 'object') results.push(parsed);
            } catch {}
          });
        }
      } else if (Array.isArray(raw)) {
        results.push(...raw);
      } else if (raw && typeof raw === 'object') {
        if (Array.isArray((raw as any).data)) results.push(...(raw as any).data);
        else results.push(raw);
      }
    }

    return results;
  },

  /**
   * 10. Bulk PO Number Upload & Confirmation (Module 5)
   */
  uploadPo: async (clientId: number | string, file: File): Promise<PoUploadResponseData> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post(`/order/parent-orders/upload-po?clientId=${clientId}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    const body = response.data;
    const raw = body?.data ?? body ?? {};
    return {
      uploadId: raw.uploadId ?? '',
      totalRows: Number(raw.totalRows ?? raw.totalCount ?? 0),
      passedCount: Number(raw.passedCount ?? raw.passCount ?? 0),
      failedCount: Number(raw.failedCount ?? raw.failCount ?? 0),
      status: raw.status ?? (body?.success ? 'SUCCESS' : ''),
    };
  },

  previewPoUpload: async (
    uploadId: string,
    page = 0,
    size = 50
  ): Promise<{ items: PoUploadPreviewRow[]; total: number }> => {
    const response = await axiosInstance.get(`/order/parent-orders/upload-po/preview/${uploadId}`, {
      params: { page, size },
    });
    const body = response.data;
    const payload = body?.data ?? body;
    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.content)
        ? payload.content
        : Array.isArray(payload?.items)
          ? payload.items
          : [];
    return {
      items: list,
      total: payload?.totalElements ?? body?.totalElements ?? list.length,
    };
  },

  confirmPoUpload: async (uploadId: string): Promise<any> => {
    const response = await axiosInstance.post(`/order/parent-orders/upload-po/confirm/${uploadId}`);
    return response.data;
  },

  abortPoUpload: async (uploadId: string): Promise<any> => {
    const response = await axiosInstance.delete(`/order/parent-orders/upload-po/abort/${uploadId}`);
    return response.data;
  },
};
