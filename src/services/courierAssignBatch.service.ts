import axiosInstance from '@/lib/axios';
import {
  EligibleCourier,
  AwbBatchJobSubmitPayload,
  AwbBatchJobResponseData,
  EligibleCouriersApiResponse,
  AwbBatchJobApiResponse,
} from '@/types/courierAssignBatch';
import { CourierPartner } from '@/types/courier';
import { CourierService } from '@/types/courierService';
import { getMediaViewUrl } from '@/services/mediaApi';

// Helper to parse NDJSON or JSON response for couriers or services list
const parseAnyList = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.content)) return raw.content;
    if (Array.isArray(raw.items)) return raw.items;
    if (raw.id != null) return [raw as T];
    return [];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.data)) return parsed.data;
        if (Array.isArray(parsed.content)) return parsed.content;
        if (parsed.id != null) return [parsed as T];
      }
    } catch {
      // NDJSON fallback
    }
    const list: T[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (l) {
        try {
          const item = JSON.parse(l);
          if (Array.isArray(item)) {
            list.push(...item);
          } else if (item && typeof item === 'object') {
            if (Array.isArray(item.data)) {
              list.push(...item.data);
            } else if (item.id != null) {
              list.push(item);
            }
          }
        } catch {
          // ignore invalid line
        }
      }
    });
    return list;
  }
  return [];
};

export const courierAssignBatchService = {
  // 1. Fetch Eligible Couriers with Pending AWB Counts & enriched logos from Courier Partners API (/courier)
  // GET /order/execution/awb-assignment/eligible-couriers
  getEligibleCouriers: async (): Promise<EligibleCourier[]> => {
    const url = '/order/execution/awb-assignment/eligible-couriers';

    // Fetch eligible couriers list
    const response = await axiosInstance.get<EligibleCouriersApiResponse | EligibleCourier[]>(url, {
      headers: { Accept: 'application/json' },
    });

    let eligibleList: EligibleCourier[] = [];
    if (Array.isArray(response.data)) {
      eligibleList = response.data;
    } else if (response.data && Array.isArray((response.data as EligibleCouriersApiResponse).data)) {
      eligibleList = (response.data as EligibleCouriersApiResponse).data;
    }

    // Fetch courier partners (from GET /courier?status=all, same as /admin/courier/partners)
    // and courier services (from GET /courier/services) to map courierServiceId -> courierId -> logoUrl
    try {
      const [partnersResult, servicesResult] = await Promise.allSettled([
        axiosInstance.get('/courier', {
          params: { status: 'all' },
          headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
        }),
        axiosInstance.get('/courier/services', {
          headers: { Accept: 'application/x-ndjson, application/json, text/plain, */*' },
        }),
      ]);

      const partners: CourierPartner[] =
        partnersResult.status === 'fulfilled' ? parseAnyList<CourierPartner>(partnersResult.value.data) : [];
      const services: CourierService[] =
        servicesResult.status === 'fulfilled' ? parseAnyList<CourierService>(servicesResult.value.data) : [];

      console.log('📦 [CourierAssignBatch] Loaded Partners:', partners.length, 'Services:', services.length);

      // Build lookups
      const serviceIdToCourierId = new Map<number, number>();
      const serviceIdToServiceType = new Map<number, string>();
      services.forEach((s) => {
        if (s && s.id != null) {
          if (s.courierId != null) {
            serviceIdToCourierId.set(Number(s.id), Number(s.courierId));
          }
          if (s.serviceType) {
            serviceIdToServiceType.set(Number(s.id), s.serviceType);
          }
        }
      });

      const partnerById = new Map<number, CourierPartner>();
      const partnerByCode = new Map<string, CourierPartner>();
      partners.forEach((p) => {
        if (p && p.id != null) {
          partnerById.set(Number(p.id), p);
        }
        if (p && p.courierCode) {
          partnerByCode.set(p.courierCode.toLowerCase().trim(), p);
        }
      });

      eligibleList = eligibleList.map((item) => {
        const foundServiceType = serviceIdToServiceType.get(Number(item.courierServiceId));
        let matchedPartner: CourierPartner | undefined;

          // 1. Relational match: courierServiceId -> service.courierId -> partner.id
          const partnerId = serviceIdToCourierId.get(Number(item.courierServiceId));
          if (partnerId != null) {
            matchedPartner = partnerById.get(partnerId);
          }

          // 2. Exact match on courierCode
          if (!matchedPartner && item.courierCode) {
            matchedPartner = partnerByCode.get(item.courierCode.toLowerCase().trim());
          }

          // 3. Prefix/contains match on courierCode
          if (!matchedPartner && item.courierCode) {
            const itemCode = item.courierCode.toLowerCase().trim();
            matchedPartner = partners.find((p) => {
              if (!p.courierCode) return false;
              const pCode = p.courierCode.toLowerCase().trim();
              return itemCode === pCode || itemCode.startsWith(pCode) || pCode.startsWith(itemCode);
            });
          }

          // 4. Match on courierServiceName vs partner courierName
          if (!matchedPartner && item.courierServiceName) {
            const serviceName = item.courierServiceName.toLowerCase().trim();
            matchedPartner = partners.find((p) => {
              if (!p.courierName) return false;
              const pName = p.courierName.toLowerCase().trim();
              return serviceName.includes(pName) || pName.includes(serviceName);
            });
          }

          // 5. Keyword match from combined text
          if (!matchedPartner) {
            const combined = `${item.courierCode || ''} ${item.courierServiceName || ''}`.toLowerCase();
            matchedPartner = partners.find((p) => {
              const pCode = (p.courierCode || '').toLowerCase().trim();
              const pName = (p.courierName || '').toLowerCase().trim();
              return (pCode && combined.includes(pCode)) || (pName && combined.includes(pName));
            });
          }

          const rawLogo = matchedPartner?.logoUrl || item.logoUrl || '';
          const finalLogoUrl = rawLogo ? getMediaViewUrl(rawLogo) : '';

          return {
            ...item,
            serviceType: foundServiceType || item.serviceType,
            logoUrl: finalLogoUrl,
            courierPartnerName: matchedPartner?.courierName,
            courierPartnerCode: matchedPartner?.courierCode,
          };
        });
    } catch (partnerErr) {
      console.warn('Could not enrich courier logos:', partnerErr);
    }

    return eligibleList;
  },

  // 2. Fetch specific Courier Service Detail (e.g. GET /courier/services/{id})
  getCourierServiceById: async (serviceId: number | string): Promise<CourierService | null> => {
    try {
      const response = await axiosInstance.get(`/courier/services/${serviceId}`, {
        headers: { Accept: 'application/json' },
      });
      if (response.data && response.data.data) {
        return response.data.data;
      }
      return response.data as unknown as CourierService;
    } catch (err) {
      console.warn(`[CourierAssignBatch] Could not fetch courier service details for ID ${serviceId}:`, err);
      return null;
    }
  },

  // 3. Submit AWB Batch API Job
  // POST /order/execution/awb-assignment/job/submit
  submitAwbBatchJob: async (
    payload: AwbBatchJobSubmitPayload
  ): Promise<AwbBatchJobResponseData> => {
    const url = '/order/execution/awb-assignment/job/submit';

    const response = await axiosInstance.post<AwbBatchJobApiResponse | { data: AwbBatchJobResponseData }>(
      url,
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      }
    );

    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data as unknown as AwbBatchJobResponseData;
  },
};
