'use client';
import React, { useState, useEffect, useRef } from 'react';
import { X, Loader2, Save, Sparkles, Search, ChevronDown, ChevronUp, Calculator, Percent, Info } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import {
  ensureProductCatalogLoaded,
  filterProductsCaseInsensitive,
  searchCatalogProductsFlexible,
} from '@/lib/productCatalogSearch';

interface Client {
  id: number;
  clientCode: string;
  clientName: string;
  logoUrl?: string;
  businessUnits?: Array<{
    id: number;
    unitCode?: string;
    unitName?: string;
    buCode?: string;
    buName?: string;
    legalName?: string;
  }>;
}

interface Product {
  id: number;
  baseProductName: string;
  defaultSku: string;
  productTypeId: number;
}

interface Sku {
  skuId: number;
  skuCode: string;
  price: number;
}

interface PriceType {
  priceTypeId: number;
  code: string;
  displayName: string;
}

const DEFAULT_PRICE_TYPES: PriceType[] = [
  { priceTypeId: 1, code: 'REGULAR', displayName: 'Regular Price' },
  { priceTypeId: 2, code: 'OFFER', displayName: 'Offer Price' },
  { priceTypeId: 3, code: 'SEASONAL', displayName: 'Seasonal Price' },
  { priceTypeId: 4, code: 'FESTIVAL', displayName: 'Festival Price' },
];

const VALID_PRICE_TYPE_IDS = [1, 2, 3, 4];

interface ClientProductShareModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  share?: any | null; // Selected share object for edit mode
  currentClientId?: number | null; // Passed to pre-populate client
  clientsList?: Client[]; // Passed down to avoid duplicate loading
  initialData?: any | null; // Pre-populate form fields when creating share from batch orders or other screens
}

const parseNdjson = (data: any): any[] => {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object') return [data];
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return trimmed
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return line;
          }
        });
    }
  }
  return [];
};

export default function ClientProductShareModal({
  open,
  onClose,
  onSuccess,
  share,
  currentClientId,
  clientsList = [],
  initialData,
}: ClientProductShareModalProps) {
  const isEdit = !!share;
  const productDropdownRef = useRef<HTMLDivElement>(null);

  // General lists
  const [clients, setClients] = useState<Client[]>(clientsList);
  const [initialProducts, setInitialProducts] = useState<Product[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [skus, setSkus] = useState<Sku[]>([]);

  // Loading states
  const [loadingClients, setLoadingClients] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingSkus, setLoadingSkus] = useState(false);
  const [saving, setSaving] = useState(false);

  // Search queries for dropdowns
  const [productSearch, setProductSearch] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);

  // Form states matching full API parameter specification
  const [clientId, setClientId] = useState<string>('');
  const [businessUnitId, setBusinessUnitId] = useState<number>(0);
  const [productId, setProductId] = useState<string>('');
  const [skuId, setSkuId] = useState<string>('');
  const [priceTypes, setPriceTypes] = useState<PriceType[]>(DEFAULT_PRICE_TYPES);
  const [loadingPriceTypes, setLoadingPriceTypes] = useState(false);
  const [priceTypeId, setPriceTypeId] = useState<number>(1);
  const [clientCategoryId, setClientCategoryId] = useState<number | string>(0);
  const [clientSkuCode, setClientSkuCode] = useState('');
  const [minQty, setMinQty] = useState<number | string>(1);
  const [bufferStock, setBufferStock] = useState<number | string>(0);
  const [leadTimeDays, setLeadTimeDays] = useState<number | string>(0);
  // 5 Essential Pricing Fields matching Backend Specification
  const [clientUnitPrice, setClientUnitPrice] = useState<number | string>(0);
  const [clientUnitCourierPrice, setClientUnitCourierPrice] = useState<number | string>(0);
  const [lakeeUnitPrice, setLakeeUnitPrice] = useState<number | string>(0);
  const [lakeeCourierPrice, setLakeeCourierPrice] = useState<number | string>(0);
  const [commissionPercent, setCommissionPercent] = useState<number | string>(0);
  const [showAdvancedPricing, setShowAdvancedPricing] = useState<boolean>(false);

  // Operational & Derived Fields
  const [basePrice, setBasePrice] = useState<number | string>(0);
  const [shippingPrice, setShippingPrice] = useState<number | string>(0);
  const [taxPrice, setTaxPrice] = useState<number | string>(0);
  const [customerDiscount, setCustomerDiscount] = useState<number | string>(0);
  const [sellingPrice, setSellingPrice] = useState<number | string>(0);
  const [transferPrice, setTransferPrice] = useState<number | string>(0);
  const [courierPrice, setCourierPrice] = useState<number | string>(0);
  const [lakeePrice, setLakeePrice] = useState<number | string>(0);
  const [commissionDirection, setCommissionDirection] = useState<number | string>(0);
  const [commissionScope, setCommissionScope] = useState<number | string>(0);
  const [discountPercent, setDiscountPercent] = useState<number | string>(0);
  const [validFrom, setValidFrom] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [validTo, setValidTo] = useState('');
  const [isListed, setIsListed] = useState<boolean>(true);
  const [isFeatured, setIsFeatured] = useState<boolean>(true);

  // Helper: Format date to YYYY-MM-DD
  const getTodayString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target as Node)) {
        setShowProductDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync passed client list or fetch clients (sorted A to Z)
  useEffect(() => {
    if (clientsList && clientsList.length > 0) {
      const sorted = [...clientsList].sort((a, b) =>
        (a.clientName || '').localeCompare(b.clientName || '', undefined, { numeric: true, sensitivity: 'base' })
      );
      setClients(sorted);
    } else if (open) {
      setLoadingClients(true);
      axiosInstance
        .get('/client', { headers: { Accept: 'application/x-ndjson' } })
        .then(({ data }) => {
          const parsed = parseNdjson(data) as Client[];
          const sorted = parsed.sort((a, b) =>
            (a.clientName || '').localeCompare(b.clientName || '', undefined, { numeric: true, sensitivity: 'base' })
          );
          setClients(sorted);
        })
        .catch((err) => console.error('Failed to load clients:', err))
        .finally(() => setLoadingClients(false));
    }
  }, [open, clientsList]);

  // Auto-set businessUnitId when clientId is selected or clients load
  useEffect(() => {
    if (clientId && (!businessUnitId || businessUnitId === 0)) {
      const selClient = clients.find((c) => String(c.id) === String(clientId));
      if (selClient && selClient.businessUnits && selClient.businessUnits.length > 0) {
        setBusinessUnitId(selClient.businessUnits[0].id);
      }
    }
  }, [clientId, clients, businessUnitId]);

  const selectedClient = React.useMemo(() => {
    return clients.find((c) => String(c.id) === String(clientId));
  }, [clients, clientId]);

  const availableBusinessUnits = React.useMemo(() => {
    return selectedClient?.businessUnits && selectedClient.businessUnits.length > 0
      ? selectedClient.businessUnits
      : [];
  }, [selectedClient]);

  const handleClientChange = (newClientId: string) => {
    setClientId(newClientId);
    const selClient = clients.find((c) => String(c.id) === String(newClientId));
    if (selClient && selClient.businessUnits && selClient.businessUnits.length > 0) {
      setBusinessUnitId(selClient.businessUnits[0].id);
    } else {
      setBusinessUnitId(0);
    }
  };

  // Fetch price types from backend or fall back to defaults
  useEffect(() => {
    if (open) {
      setLoadingPriceTypes(true);
      axiosInstance
        .get('/prod/price-types', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
          responseType: 'text',
          transformResponse: [(data) => data],
        })
        .then(({ data }) => {
          const parsed = parseNdjson(data) as PriceType[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            parsed.sort((a, b) => ((a as any).priority ?? a.priceTypeId) - ((b as any).priority ?? b.priceTypeId));
            setPriceTypes(parsed);
          }
        })
        .catch((err) => console.warn('Failed to load price types from /prod/price-types, using defaults:', err))
        .finally(() => setLoadingPriceTypes(false));
    }
  }, [open]);

  // Initial fetch of product catalog so dropdown has options right away
  useEffect(() => {
    if (open) {
      ensureProductCatalogLoaded().catch(() => {});
      setLoadingProducts(true);
      axiosInstance
        .get('/prod/products', {
          headers: { Accept: 'application/x-ndjson, application/json, */*' },
          responseType: 'text',
          transformResponse: [(data) => data],
        })
        .then(({ data }) => {
          const parsed = parseNdjson(data) as Product[];
          setInitialProducts(parsed);
          setProducts(parsed);
        })
        .catch((err) => console.warn('Failed to load initial products:', err))
        .finally(() => setLoadingProducts(false));
    }
  }, [open]);

  // Handle product search as query (min 3 chars, case-insensitive, multi-keyword)
  useEffect(() => {
    if (!open) return;
    const rawQuery = productSearch.trim();
    const q = rawQuery.toLowerCase();

    if (!q) {
      setProducts(initialProducts);
      setLoadingProducts(false);
      return;
    }

    if (q.length < 3) {
      setProducts([]);
      setLoadingProducts(false);
      return;
    }

    // 1. Filter initial products locally with keyword/case-insensitive support
    const localMatches = filterProductsCaseInsensitive(
      initialProducts as any[],
      rawQuery,
      100
    ) as Product[];
    setProducts(localMatches);

    // 2. Flexible catalog + live search across full catalog
    let cancelled = false;
    const delayDebounce = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const fetchedProducts = (await searchCatalogProductsFlexible(rawQuery, {
          minLength: 3,
          limit: 150,
        })) as Product[];

        if (cancelled) return;

        const map = new Map<number, Product>();
        [...localMatches, ...fetchedProducts].forEach((p) => {
          if (p && p.id) map.set(Number(p.id), p);
        });

        const results = Array.from(map.values());
        setProducts(results);

        // Auto-select if exact defaultSku or baseProductName match found and no product selected yet
        if (!productId && results.length > 0) {
          const exact = results.find(
            (p) =>
              (p.defaultSku && p.defaultSku.toLowerCase() === q) ||
              (p.baseProductName && p.baseProductName.toLowerCase() === q)
          );
          if (exact) {
            handleProductSelect(exact);
          } else if (results.length === 1 && q.length >= 3) {
            handleProductSelect(results[0]);
          }
        }
      } catch (err) {
        console.error('Failed to search products:', err);
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(delayDebounce);
    };
  }, [productSearch, open, initialProducts]);

  // Fetch SKUs once product changes
  useEffect(() => {
    if (!productId || productId === '') {
      setSkus([]);
      return;
    }
    setLoadingSkus(true);
    axiosInstance
      .get(`/prod/sku/product/${productId}`, {
        headers: { Accept: 'application/x-ndjson, application/json, */*' },
        responseType: 'text',
        transformResponse: [(data) => data],
      })
      .then(({ data }) => {
        const parsed = parseNdjson(data) as Sku[];
        setSkus(parsed);
        if (parsed.length > 0 && !isEdit) {
          setSkuId(String(parsed[0].skuId));
          setClientSkuCode((prev) => prev || parsed[0].skuCode);
        }
      })
      .catch((err) => {
        console.error('Failed to load skus:', err);
        setSkus([]);
      })
      .finally(() => setLoadingSkus(false));
  }, [productId, isEdit]);

  // Load share details if in Edit mode, else defaults / initialData
  useEffect(() => {
    if (open) {
      if (share) {
        setClientId(String(share.clientId ?? ''));
        setBusinessUnitId(share.businessUnitId ?? 0);
        setProductId(String(share.productId ?? ''));
        setSkuId(String(share.skuId ?? ''));
        const sPtId = Number(share.priceTypeId);
        setPriceTypeId(sPtId && VALID_PRICE_TYPE_IDS.includes(sPtId) ? sPtId : 1);
        setClientCategoryId(share.clientCategoryId ?? 0);
        setClientSkuCode(share.clientSkuCode || '');
        setMinQty(share.minQty ?? 1);
        setBufferStock(share.bufferStock ?? 0);
        setLeadTimeDays(share.leadTimeDays ?? 0);
        setBasePrice(share.basePrice ?? 0);
        setShippingPrice(share.shippingPrice ?? 0);
        setTaxPrice(share.taxPrice ?? 0);
        setCustomerDiscount(share.customerDiscount ?? 0);
        const sp = share.sellingPrice ?? 0;
        const cp = share.courierPrice ?? 0;
        const expectedTp = Number((Number(sp) + Number(cp)).toFixed(2));
        setSellingPrice(sp);
        setCourierPrice(cp);
        const savedTp = share.transferPrice !== undefined && share.transferPrice !== null ? Number(share.transferPrice) : 0;
        setTransferPrice(savedTp > 0 ? savedTp : expectedTp);
        setLakeePrice(share.lakeePrice ?? 0);
        setLakeeCourierPrice(share.lakeeCourierPrice ?? 0);
        setCommissionPercent(share.commissionPercent ?? 0);

        // Populate 5 Essential Pricing Fields
        const sClientUnitPrice = share.clientUnitPrice !== undefined && share.clientUnitPrice !== null
          ? share.clientUnitPrice
          : sp;
        const sClientCourier = share.clientUnitCourierPrice !== undefined && share.clientUnitCourierPrice !== null
          ? share.clientUnitCourierPrice
          : cp;
        const sLakeeUnit = share.lakeeUnitPrice !== undefined && share.lakeeUnitPrice !== null
          ? share.lakeeUnitPrice
          : (share.lakeePrice ?? 0);
        const sLakeeCourier = share.lakeeUnitCourierPrice !== undefined && share.lakeeUnitCourierPrice !== null
          ? share.lakeeUnitCourierPrice
          : share.lakeeCourierPrice !== undefined && share.lakeeCourierPrice !== null
          ? share.lakeeCourierPrice
          : 0;

        setClientUnitPrice(sClientUnitPrice);
        setClientUnitCourierPrice(sClientCourier);
        setLakeeUnitPrice(sLakeeUnit);
        setLakeeCourierPrice(sLakeeCourier);
        setCommissionDirection(share.commissionDirection ?? 0);
        setCommissionScope(share.commissionScope ?? 0);
        setDiscountPercent(share.discountPercent ?? 0);
        const resolvedValidFrom = share.validFrom ? share.validFrom.split('T')[0] : getTodayString();
        setValidFrom(resolvedValidFrom);
        setEffectiveDate(
          share.effectiveDate ? share.effectiveDate.split('T')[0] : resolvedValidFrom
        );
        setValidTo(share.validTo ? share.validTo.split('T')[0] : getTodayString());
        setIsListed(share.isListed ?? true);
        setIsFeatured(share.isFeatured ?? true);

        const initialName = share.baseProductName || share.productName || share.clientProductName || share.clientSkuCode || '';
        if (initialName) {
          setProductSearch(initialName);
        }

        if (share.productId) {
          axiosInstance
            .get(`/prod/products/${share.productId}`)
            .then(({ data }) => {
              if (data?.success && data?.data) {
                setProductSearch(data.data.baseProductName || '');
              } else if (data && data.baseProductName) {
                setProductSearch(data.baseProductName);
              }
            })
            .catch(() => {});
        }
      } else {
        const rawCId = (currentClientId && Number(currentClientId) > 0)
          ? String(currentClientId)
          : (initialData?.clientId && Number(initialData.clientId) > 0)
          ? String(initialData.clientId)
          : '';
        setClientId(rawCId);

        const selClient = (clientsList || clients || []).find((c) => String(c.id) === rawCId);
        let resolvedBuId = 0;
        if (selClient?.businessUnits && selClient.businessUnits.length > 0) {
          const match = initialData?.businessUnitId && selClient.businessUnits.find((bu) => Number(bu.id) === Number(initialData.businessUnitId));
          resolvedBuId = match ? match.id : selClient.businessUnits[0].id;
        } else if (initialData?.businessUnitId) {
          resolvedBuId = Number(initialData.businessUnitId);
        }
        setBusinessUnitId(resolvedBuId);

        const initialCode = initialData?.clientSkuCode || initialData?.productCode || '';
        const initialName =
          initialData?.productName || initialData?.clientProductName || initialCode || '';
        const initialPrice = Number(
          initialData?.sellingPrice ?? initialData?.clientUnitPrice ?? initialData?.price ?? 0
        );

        setProductId(initialData?.productId ? String(initialData.productId) : '');
        setSkuId(initialData?.skuId ? String(initialData.skuId) : '');
        const initPtId = Number(initialData?.priceTypeId);
        setPriceTypeId(initPtId && VALID_PRICE_TYPE_IDS.includes(initPtId) ? initPtId : 1);
        setClientCategoryId(initialData?.clientCategoryId ?? 0);
        setClientSkuCode(initialCode);
        setMinQty(initialData?.minQty ?? 1);
        setBufferStock(initialData?.bufferStock ?? 0);
        setLeadTimeDays(initialData?.leadTimeDays ?? 0);
        setBasePrice(initialData?.basePrice ?? initialPrice);
        setShippingPrice(initialData?.shippingPrice ?? 0);
        setTaxPrice(initialData?.taxPrice ?? 0);
        setCustomerDiscount(initialData?.customerDiscount ?? 0);
        setSellingPrice(initialPrice);
        setCourierPrice(initialData?.courierPrice ?? 0);
        setTransferPrice(initialData?.transferPrice ?? initialPrice);
        setLakeePrice(initialData?.lakeePrice ?? 0);
        setLakeeCourierPrice(initialData?.lakeeCourierPrice ?? 0);
        setCommissionPercent(initialData?.commissionPercent ?? 0);

        // Populate 5 Essential Pricing Fields
        const initCup = initialData?.clientUnitPrice ?? initialPrice;
        const initCucp = initialData?.clientUnitCourierPrice ?? initialData?.courierPrice ?? 0;
        const initLup = initialData?.lakeeUnitPrice ?? initialData?.lakeePrice ?? 0;
        const initLcp = initialData?.lakeeUnitCourierPrice ?? initialData?.lakeeCourierPrice ?? 0;
        const initComm = initialData?.commissionPercent ?? 0;

        setClientUnitPrice(initCup);
        setClientUnitCourierPrice(initCucp);
        setLakeeUnitPrice(initLup);
        setLakeeCourierPrice(initLcp);
        setCommissionPercent(initComm);
        setCommissionDirection(initialData?.commissionDirection ?? 0);
        setCommissionScope(initialData?.commissionScope ?? 0);
        setDiscountPercent(initialData?.discountPercent ?? 0);
        setValidFrom(getTodayString());
        setEffectiveDate(
          initialData?.effectiveDate ? String(initialData.effectiveDate).split('T')[0] : getTodayString()
        );
        setValidTo(getTodayString());
        setIsListed(true);
        setIsFeatured(true);
        setProductSearch(initialName);

        if (initialData?.productId) {
          axiosInstance
            .get(`/prod/products/${initialData.productId}`)
            .then(({ data }) => {
              if (data?.success && data?.data) {
                setProductSearch(data.data.baseProductName || '');
              } else if (data && data.baseProductName) {
                setProductSearch(data.baseProductName);
              }
            })
            .catch(() => {});
        }
      }
    }
  }, [open, share, currentClientId, clientsList, clients, initialData]);

  // Auto-populate priceTypeId, clientSkuCode on product select
  const handleProductSelect = (prod: Product) => {
    setProductId(String(prod.id));
    setProductSearch(prod.baseProductName);
    // DO NOT set priceTypeId to prod.productTypeId!
    // prod.productTypeId is a product category/type ID (e.g. 673), NOT price_type_master ID.
    // Valid active price types are: 1=REGULAR, 2=OFFER, 3=SEASONAL, 4=FESTIVAL.
    setPriceTypeId((prev) => (prev && VALID_PRICE_TYPE_IDS.includes(prev) ? prev : 1));
    setClientSkuCode(prod.defaultSku || '');
    setShowProductDropdown(false);
  };

  // Handlers for 5 Essential Pricing Fields
  const handleClientUnitPriceChange = (val: number | string) => {
    setClientUnitPrice(val);
    const cup = val === '' ? 0 : Number(val);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));
    setSellingPrice(clientTotal);
    setTransferPrice(clientTotal);
    setBasePrice(cup);

    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lcp = lakeeCourierPrice === '' ? 0 : Number(lakeeCourierPrice);
    const lakeeTotal = Number((lup + lcp).toFixed(2));
    if (clientTotal > 0 && lakeeTotal > 0) {
      const comm = Number((((clientTotal - lakeeTotal) / clientTotal) * 100).toFixed(2));
      setCommissionPercent(comm);
    }
  };

  const handleClientCourierPriceChange = (val: number | string) => {
    setClientUnitCourierPrice(val);
    const cucp = val === '' ? 0 : Number(val);
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));
    setCourierPrice(cucp);
    setShippingPrice(cucp);
    setSellingPrice(clientTotal);
    setTransferPrice(clientTotal);

    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lcp = lakeeCourierPrice === '' ? 0 : Number(lakeeCourierPrice);
    const lakeeTotal = Number((lup + lcp).toFixed(2));
    if (clientTotal > 0 && lakeeTotal > 0) {
      const comm = Number((((clientTotal - lakeeTotal) / clientTotal) * 100).toFixed(2));
      setCommissionPercent(comm);
    }
  };

  const handleLakeeUnitPriceChange = (val: number | string) => {
    setLakeeUnitPrice(val);
    const lup = val === '' ? 0 : Number(val);
    setLakeePrice(lup);

    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));

    const lcp = lakeeCourierPrice === '' ? 0 : Number(lakeeCourierPrice);
    const lakeeTotal = Number((lup + lcp).toFixed(2));

    if (clientTotal > 0) {
      const comm = Number((((clientTotal - lakeeTotal) / clientTotal) * 100).toFixed(2));
      setCommissionPercent(comm);
    }
  };

  const handleLakeeCourierPriceChange = (val: number | string) => {
    setLakeeCourierPrice(val);
    const lcp = val === '' ? 0 : Number(val);

    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));

    const lup = lakeeUnitPrice === '' ? 0 : Number(lakeeUnitPrice);
    const lakeeTotal = Number((lup + lcp).toFixed(2));

    if (clientTotal > 0) {
      const comm = Number((((clientTotal - lakeeTotal) / clientTotal) * 100).toFixed(2));
      setCommissionPercent(comm);
    }
  };

  const handleCommissionPercentChange = (val: number | string) => {
    setCommissionPercent(val);
    if (val === '') return;
    const comm = Number(val);
    const cup = clientUnitPrice === '' ? 0 : Number(clientUnitPrice);
    const cucp = clientUnitCourierPrice === '' ? 0 : Number(clientUnitCourierPrice);
    const clientTotal = Number((cup + cucp).toFixed(2));

    if (clientTotal > 0) {
      const lakeeTotal = Number((clientTotal * (1 - comm / 100)).toFixed(2));
      const lcp = lakeeCourierPrice === '' ? 0 : Number(lakeeCourierPrice);
      const lup = Math.max(0, Number((lakeeTotal - lcp).toFixed(2)));
      setLakeeUnitPrice(lup);
      setLakeePrice(lup);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!clientId || clientId === '0' || clientId.trim() === '') {
      toast.error('Client is required. Please select a client.');
      return;
    }
    if (!productId) {
      toast.error('Product is required');
      return;
    }
    if (!skuId) {
      toast.error('SKU is required');
      return;
    }

    const toSafeNumber = (val: any, fallback = 0): number => {
      if (val === null || val === undefined || val === '') return fallback;
      const num = Number(val);
      return isNaN(num) ? fallback : num;
    };

    const cupNum = toSafeNumber(clientUnitPrice, 0);
    const cucpNum = toSafeNumber(clientUnitCourierPrice, 0);
    const lupNum = toSafeNumber(lakeeUnitPrice, 0);
    const lcpNum = toSafeNumber(lakeeCourierPrice, 0);
    const commNum = toSafeNumber(commissionPercent, 0);
    const clientTotalNum = Number((cupNum + cucpNum).toFixed(2));

    const spNum = toSafeNumber(sellingPrice, clientTotalNum);
    const cpNum = toSafeNumber(courierPrice, cucpNum);
    const tpNum = toSafeNumber(transferPrice, clientTotalNum);

    // Auto-harmonize transfer price to prevent validation discrepancies
    const expectedTransferPrice = Number((spNum + cpNum).toFixed(2));
    const finalTransferPrice = Math.abs(tpNum - expectedTransferPrice) <= 0.01 ? tpNum : expectedTransferPrice;

    // Ensure businessUnitId is valid for selected client to avoid foreign key integrity violations
    let finalBuId = toSafeNumber(businessUnitId, 0);
    if (selectedClient?.businessUnits && selectedClient.businessUnits.length > 0) {
      const buExists = selectedClient.businessUnits.some((b) => Number(b.id) === Number(finalBuId));
      if (!buExists) {
        finalBuId = selectedClient.businessUnits[0].id;
        console.log(`[ClientProductShare] Corrected invalid businessUnitId ${businessUnitId} to client's primary BU ${finalBuId}`);
      }
    }

    setSaving(true);
    const toastId = toast.loading(isEdit ? 'Updating client product share...' : 'Creating client product share...');

    const selectedProd = products.find((p) => String(p.id) === String(productId));
    const selectedSku = skus.find((s) => String(s.skuId) === String(skuId));
    const selectedBu = availableBusinessUnits.find((b) => b.id === finalBuId);

    const resolvedSkuCode =
      selectedSku?.skuCode ||
      share?.skuCode ||
      selectedProd?.defaultSku ||
      share?.productSku ||
      (clientSkuCode || '').trim() ||
      '';

    // Full payload structure matching API specification
    const payload = {
      // Identification & Catalog Fields
      clientId: toSafeNumber(clientId, 0),
      clientCode: selectedClient?.clientCode || share?.clientCode || '',
      businessUnitId: finalBuId,
      businessUnitCode: selectedBu?.unitCode || selectedBu?.buCode || share?.businessUnitCode || '',
      productId: toSafeNumber(productId, 0),
      productSku: resolvedSkuCode,
      skuId: toSafeNumber(skuId, 0),
      skuCode: resolvedSkuCode,
      priceTypeId: toSafeNumber(priceTypeId, 1),
      clientCategoryId: toSafeNumber(clientCategoryId, 0),
      clientSkuCode: (clientSkuCode || '').trim() || resolvedSkuCode,

      // Core 5 Pricing Fields
      clientUnitPrice: cupNum,
      clientUnitCourierPrice: cucpNum,
      lakeeUnitPrice: lupNum,
      lakeeCourierPrice: lcpNum,
      lakeeUnitCourierPrice: lcpNum,
      commissionPercent: commNum,

      // Operational & Derived Pricing Fields
      minQty: toSafeNumber(minQty, 1),
      bufferStock: toSafeNumber(bufferStock, 0),
      leadTimeDays: toSafeNumber(leadTimeDays, 0),
      basePrice: toSafeNumber(basePrice, cupNum),
      shippingPrice: cpNum,
      taxPrice: toSafeNumber(taxPrice, 0),
      customerDiscount: toSafeNumber(customerDiscount, 0),
      sellingPrice: spNum > 0 ? spNum : clientTotalNum,
      transferPrice: finalTransferPrice > 0 ? finalTransferPrice : clientTotalNum,
      courierPrice: cpNum,
      lakeePrice: lupNum,
      commissionDirection: toSafeNumber(commissionDirection, 0),
      commissionScope: toSafeNumber(commissionScope, 0),
      discountPercent: toSafeNumber(discountPercent, 0),

      // Validity & Status Flags
      validFrom: validFrom || getTodayString(),
      effectiveDate: effectiveDate || validFrom || getTodayString(),
      validTo: validTo || getTodayString(),
      isListed: Boolean(isListed),
      isFeatured: Boolean(isFeatured),
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') || '' : '';
    const authHeader = token ? ` -H 'Authorization: Bearer ${token}'` : " -H 'Authorization: Bearer <TOKEN>'";
    const method = isEdit && share ? 'PUT' : 'POST';
    const endpoint = isEdit && share ? `/prod/client-product-share/${share.clientShareId}` : '/prod/client-product-share';
    const fullUrl = `https://v2.lakeetech.com${endpoint}`;
    const payloadJson = JSON.stringify(payload);
    const escapedPayload = payloadJson.replace(/'/g, "'\\''");

    const curlCreateShare = `curl -X '${method}' \\
  '${fullUrl}' \\
  -H 'accept: application/json, */*' \\
  -H 'Content-Type: application/json' \\
 ${authHeader} \\
  -d '${escapedPayload}'`;

    console.group('%c🚀 [CREATE CLIENT SHARE] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
    console.log('%cEndpoint:', 'color: #3b82f6; font-weight: bold;', fullUrl);
    console.log('%cMethod:', 'color: #8b5cf6; font-weight: bold;', method);
    console.log('%cPayload:', 'color: #f59e0b; font-weight: bold;', payload);
    console.log('\n%c📋 cURL Request Command:', 'color: #10b981; font-weight: bold;');
    console.log(curlCreateShare);
    console.groupEnd();

    try {
      let res;
      if (isEdit && share) {
        res = await axiosInstance.put(`/prod/client-product-share/${share.clientShareId}`, payload, {
          headers: { 'Content-Type': 'application/json', Accept: 'application/json, */*' },
        });
      } else {
        res = await axiosInstance.post('/prod/client-product-share', payload, {
          headers: { 'Content-Type': 'application/json', Accept: 'application/json, */*' },
        });
      }

      console.group('%c✅ [CREATE CLIENT SHARE] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
      console.log('%cResponse Status:', 'color: #10b981; font-weight: bold;', res.status, res.statusText || 'OK');
      console.log('%cResponse Headers:', 'color: #64748b;', res.headers);
      console.log('%cResponse Body:', 'color: #0ea5e9; font-weight: bold;', res.data);
      console.log('\n%c📋 cURL Command Used:', 'color: #64748b;', curlCreateShare);
      console.groupEnd();

      if (!isEdit) {
        let createdId = null;
        let parsed = res.data;
        if (typeof parsed === 'string') {
          const list = parseNdjson(parsed);
          parsed = Array.isArray(list) && list.length > 0 ? list[0] : null;
        }
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed = parsed[0];
        }
        if (parsed && typeof parsed === 'object') {
          createdId =
            Number(parsed.clientShareId || parsed.id || parsed.data?.clientShareId || parsed.data?.id || 0) || null;
        }

        // Fallback: If POST response didn't include the ID directly, look up the newly created DRAFT share
        if (!createdId && payload.clientId) {
          try {
            console.log('[ClientProductShare] Querying newly created DRAFT share for clientId:', payload.clientId);
            const draftRes = await axiosInstance.get(
              `/prod/client-product-share?clientId=${payload.clientId}&shareStatus=DRAFT`,
              {
                headers: { Accept: 'application/x-ndjson, application/json, */*' },
                responseType: 'text',
                transformResponse: [(d) => d],
              }
            );
            const draftShares = parseNdjson(draftRes.data);
            if (Array.isArray(draftShares) && draftShares.length > 0) {
              const matched = draftShares.find(
                (s) =>
                  (payload.skuId && Number(s.skuId) === Number(payload.skuId)) ||
                  (payload.clientSkuCode && String(s.clientSkuCode).trim().toLowerCase() === String(payload.clientSkuCode).trim().toLowerCase()) ||
                  (payload.productId && Number(s.productId) === Number(payload.productId))
              ) || draftShares[0];
              if (matched?.clientShareId) {
                createdId = Number(matched.clientShareId);
                console.log('[ClientProductShare] Found created share ID from DRAFT list:', createdId);
              }
            }
          } catch (lookupErr) {
            console.warn('[ClientProductShare] Could not look up DRAFT shares:', lookupErr);
          }
        }

        // Trigger Approval API: POST /prod/client-product-share/approve with [shareId]
        if (createdId) {
          const curlApprove = `curl -X 'POST' \\
  'https://v2.lakeetech.com/prod/client-product-share/approve' \\
  -H 'accept: */*' \\
  -H 'Content-Type: application/json' \\
 ${authHeader} \\
  -d '[${createdId}]'`;

          console.group('%c🚀 [APPROVE CLIENT SHARE] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
          console.log('%cShare ID to Approve:', 'color: #8b5cf6; font-weight: bold;', createdId);
          console.log('\n%c📋 cURL Request Command:', 'color: #10b981; font-weight: bold;');
          console.log(curlApprove);
          console.groupEnd();

          try {
            const approveRes = await axiosInstance.post('/prod/client-product-share/approve', [createdId]);
            console.group('%c✅ [APPROVE CLIENT SHARE] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
            console.log('%cResponse Status:', 'color: #10b981; font-weight: bold;', approveRes.status);
            console.log('%cResponse Body:', 'color: #0ea5e9; font-weight: bold;', approveRes.data);
            console.groupEnd();
            toast.success('Product Share created & approved successfully!', { id: toastId });
          } catch (approveErr: any) {
            console.group('%c❌ [APPROVE CLIENT SHARE] Response Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
            console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', approveErr.response?.status);
            console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', approveErr.response?.data);
            console.log('\n%c📋 cURL to Reproduce:', 'color: #f59e0b; font-weight: bold;');
            console.log(curlApprove);
            console.groupEnd();
            toast.warning('Product Share created, but approval failed. Please approve manually in Client Share.', { id: toastId });
          }
        } else {
          console.warn('[ClientProductShare] Created share ID could not be resolved for approval.');
          toast.success('Product Share created successfully!', { id: toastId });
        }

        // Revalidate specific staging row if invoked from batch order validation
        if (initialData?.stagingId) {
          const curlRevalidate = `curl -X 'POST' \\
  'https://v2.lakeetech.com/order/staging/revalidate/${initialData.stagingId}' \\
  -H 'accept: */*' \\
 ${authHeader}`;

          console.group('%c🚀 [REVALIDATE STAGING ROW] Request & cURL', 'color: #3b82f6; font-weight: bold; font-size: 13px;');
          console.log('%cStaging ID:', 'color: #8b5cf6; font-weight: bold;', initialData.stagingId);
          console.log('\n%c📋 cURL Request Command:', 'color: #10b981; font-weight: bold;');
          console.log(curlRevalidate);
          console.groupEnd();

          try {
            const revalRes = await axiosInstance.post(`/order/staging/revalidate/${initialData.stagingId}`);
            console.group('%c✅ [REVALIDATE STAGING ROW] Response Success', 'color: #10b981; font-weight: bold; font-size: 13px;');
            console.log('%cResponse Status:', 'color: #10b981; font-weight: bold;', revalRes.status);
            console.log('%cResponse Body:', 'color: #0ea5e9; font-weight: bold;', revalRes.data);
            console.groupEnd();
          } catch (revalErr: any) {
            console.group('%c⚠️ [REVALIDATE STAGING ROW] Note/Error', 'color: #f59e0b; font-weight: bold; font-size: 13px;');
            console.log('Revalidation note:', revalErr.response?.data || revalErr.message);
            console.groupEnd();
          }
        }
      } else {
        toast.success('Product Share updated successfully!', { id: toastId });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      console.group('%c❌ [CREATE CLIENT SHARE] Response Error', 'color: #ef4444; font-weight: bold; font-size: 13px;');
      console.log('%cError Status:', 'color: #ef4444; font-weight: bold;', err.response?.status, err.response?.statusText);
      console.log('%cError Headers:', 'color: #64748b;', err.response?.headers);
      console.log('%cError Response Body:', 'color: #ef4444; font-weight: bold;', err.response?.data);
      console.log('\n%c📋 cURL to Reproduce Error:', 'color: #f59e0b; font-weight: bold;');
      console.log(curlCreateShare);
      console.log('Full Error Object:', err);
      console.groupEnd();

      // 409 Conflict: Share already exists in database or integrity conflict
      if (!isEdit && (err.response?.status === 409 || err.response?.data?.code === '409' || String(err.response?.data?.message || '').toLowerCase().includes('integrity'))) {
        console.log('[ClientProductShare] 409 Conflict detected. Checking if product share already exists for client:', payload.clientId);
        toast.loading('Product share already exists in database. Looking up and approving...', { id: toastId });

        try {
          // 1. Fetch shares for this client (both DRAFT and all)
          const [draftRes, allRes] = await Promise.allSettled([
            axiosInstance.get(`/prod/client-product-share?clientId=${payload.clientId}&shareStatus=DRAFT`, {
              headers: { Accept: 'application/x-ndjson, application/json, */*' },
              responseType: 'text',
              transformResponse: [(d) => d],
            }),
            axiosInstance.get(`/prod/client-product-share?clientId=${payload.clientId}`, {
              headers: { Accept: 'application/x-ndjson, application/json, */*' },
              responseType: 'text',
              transformResponse: [(d) => d],
            }),
          ]);

          let existingList = [];
          if (draftRes.status === 'fulfilled') {
            existingList.push(...parseNdjson(draftRes.value.data));
          }
          if (allRes.status === 'fulfilled') {
            existingList.push(...parseNdjson(allRes.value.data));
          }

          // Match by skuId, clientSkuCode, or productId
          const matched = existingList.find(
            (s) =>
              (payload.skuId && Number(s.skuId) === Number(payload.skuId)) ||
              (payload.clientSkuCode && String(s.clientSkuCode).trim().toLowerCase() === String(payload.clientSkuCode).trim().toLowerCase()) ||
              (payload.productId && Number(s.productId) === Number(payload.productId))
          );

          if (matched && matched.clientShareId) {
            console.log('[ClientProductShare] Found existing share ID:', matched.clientShareId, 'Status:', matched.shareStatus);

            // Call Approval API from Draft tab
            try {
              console.log('[ClientProductShare] Approving existing share ID:', matched.clientShareId);
              await axiosInstance.post('/prod/client-product-share/approve', [matched.clientShareId]);
              console.log('[ClientProductShare] Existing share approved successfully via POST /prod/client-product-share/approve');
            } catch (apprErr) {
              console.warn('[ClientProductShare] Approve call note:', apprErr);
            }

            // Also update the existing share with new pricing parameters if needed
            try {
              await axiosInstance.put(`/prod/client-product-share/${matched.clientShareId}`, payload, {
                headers: { 'Content-Type': 'application/json', Accept: 'application/json, */*' },
              });
            } catch (putErr) {
              console.warn('[ClientProductShare] Update note:', putErr);
            }

            // Revalidate staging row
            if (initialData?.stagingId) {
              try {
                console.log('[ClientProductShare] Revalidating staging row:', initialData.stagingId);
                await axiosInstance.post(`/order/staging/revalidate/${initialData.stagingId}`);
              } catch (revalErr) {
                console.warn('[ClientProductShare] Row revalidate note:', revalErr);
              }
            }

            toast.success('Product Share already existed — approved and order re-validated!', { id: toastId });
            onSuccess();
            onClose();
            return;
          }

          // 2. If not found in existing list, retry POST without commission direction/scope
          console.log('[ClientProductShare] Retrying POST without commission direction/scope...');
          const { commissionDirection: _cd, commissionScope: _cs, ...retryPayload } = payload;
          const retryRes = await axiosInstance.post('/prod/client-product-share', retryPayload, {
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, */*' },
          });

          const retryCreatedId =
            retryRes.data?.clientShareId ||
            retryRes.data?.id ||
            retryRes.data?.data?.clientShareId ||
            retryRes.data?.data?.id;

          if (retryCreatedId) {
            await axiosInstance.post('/prod/client-product-share/approve', [retryCreatedId]);
          }
          if (initialData?.stagingId) {
            await axiosInstance.post(`/order/staging/revalidate/${initialData.stagingId}`);
          }

          toast.success('Product Share created & approved successfully!', { id: toastId });
          onSuccess();
          onClose();
          return;
        } catch (recoverErr) {
          console.error('[ClientProductShare] Failed 409 recovery:', recoverErr);
        }
      }

      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Action failed. Please verify the details.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Content */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                {isEdit ? 'Edit Client Share' : 'Create Client Share'}
              </h2>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isEdit ? `Modifying Share ID: ${share?.clientShareId}` : 'Share a product SKU with a client and define custom pricing & logistics parameters'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Section 1: Client & Product Identification */}
          <div>
            <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-3">
              1. Client & Product Identification
            </h3>


            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              {/* Client Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Client <span className="text-red-500">*</span>
                </label>
                <select
                  value={clientId}
                  onChange={(e) => handleClientChange(e.target.value)}
                  disabled={isEdit || saving || loadingClients}
                  className={`w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-medium disabled:opacity-60 disabled:cursor-not-allowed ${
                    !clientId || clientId === '0'
                      ? 'border-amber-300 dark:border-amber-700 ring-1 ring-amber-300/50'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <option value="">{loadingClients ? 'Loading clients...' : 'Select Client *'}</option>
                  {clients.map((c) => (
                    <option key={`client-opt-${c.id}`} value={c.id}>
                      {c.clientName} {c.clientCode ? `(${c.clientCode})` : ''}
                    </option>
                  ))}
                </select>
                {(!clientId || clientId === '0') && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-medium">Please select a Client to create share</p>
                )}
              </div>

              {/* Business Unit Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business Unit
                </label>
                <select
                  value={businessUnitId || ''}
                  onChange={(e) => setBusinessUnitId(Number(e.target.value))}
                  disabled={isEdit || saving || availableBusinessUnits.length === 0}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {availableBusinessUnits.length === 0 ? (
                    <option value="0">Default Business Unit</option>
                  ) : (
                    availableBusinessUnits.map((bu) => (
                      <option key={`bu-opt-${bu.id}`} value={bu.id}>
                        {bu.unitName || bu.buName || bu.legalName || bu.unitCode || bu.buCode || `Business Unit #${bu.id}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Product ID (Search Autocomplete Input) */}
              <div className="relative md:col-span-2" ref={productDropdownRef}>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Search & Select Product <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required={!productId}
                    placeholder="Type name or SKU to search products..."
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setShowProductDropdown(true);
                      if (productId) setProductId('');
                    }}
                    onFocus={() => setShowProductDropdown(true)}
                    className="w-full h-10 pl-9 pr-4 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-medium"
                  />
                  {loadingProducts && (
                    <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-500" />
                  )}
                </div>

                {/* Dropdown Options */}
                {showProductDropdown && (
                  <div className="absolute left-0 right-0 mt-1.5 max-h-56 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 divide-y divide-slate-100 dark:divide-slate-800">
                    {loadingProducts && products.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 size={15} className="animate-spin text-blue-500" />
                        Searching product catalog...
                      </div>
                    ) : products.length > 0 ? (
                      products.map((prod) => (
                        <button
                          key={`prod-opt-${prod.id}`}
                          type="button"
                          onClick={() => handleProductSelect(prod)}
                          className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 truncate flex flex-col gap-0.5 transition-colors"
                        >
                          <p className="font-semibold text-slate-800 dark:text-slate-100">{prod.baseProductName}</p>
                          <p className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">SKU: {prod.defaultSku}</p>
                        </button>
                      ))
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">
                        No products found matching &quot;{productSearch}&quot;
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* SKU Selection (fetched based on ProductId) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  SKU <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={loadingSkus || !productId}
                  value={skuId}
                  onChange={(e) => {
                    setSkuId(e.target.value);
                    const selected = skus.find((s) => String(s.skuId) === e.target.value);
                    if (selected) {
                      setClientSkuCode(selected.skuCode);
                    }
                  }}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200"
                >
                  <option value="">{loadingSkus ? 'Fetching SKUs...' : !productId ? 'Select Product First' : 'Select SKU'}</option>
                  {skuId && !skus.some((s) => String(s.skuId) === String(skuId)) && (
                    <option value={skuId}>
                      {share?.skuCode || share?.clientSkuCode || clientSkuCode || `SKU #${skuId}`}
                    </option>
                  )}
                  {skus.map((s) => (
                    <option key={`sku-opt-${s.skuId}`} value={s.skuId}>
                      {s.skuCode} {s.price ? `(Price: ${s.price})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Client SKU Code */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Client SKU Code <span className="text-slate-400 font-normal">(Change if different)</span>
                </label>
                <input
                  type="text"
                  required
                  value={clientSkuCode}
                  onChange={(e) => setClientSkuCode(e.target.value)}
                  placeholder="e.g. APR-ACS-FSJ-0001"
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-mono"
                />
              </div>

              {/* Price Type Selection */}
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Price Type <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={saving || loadingPriceTypes}
                  value={priceTypeId || 1}
                  onChange={(e) => setPriceTypeId(Number(e.target.value))}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {priceTypes.map((pt) => (
                    <option key={`price-type-${pt.priceTypeId}`} value={pt.priceTypeId}>
                      {pt.displayName || pt.code} (ID: {pt.priceTypeId})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  Valid price types in system: 1=REGULAR, 2=OFFER, 3=SEASONAL, 4=FESTIVAL. Default is Regular.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Logistics & Settings */}
          <div>
            <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-3">
              2. Quantities & Logistics
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Min Qty <span className="text-slate-400 font-normal">(Default 1)</span>
                </label>
                <input
                  type="number"
                  min={1}
                  value={minQty}
                  onChange={(e) => setMinQty(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Buffer Stock
                </label>
                <input
                  type="number"
                  min={0}
                  value={bufferStock}
                  onChange={(e) => setBufferStock(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lead Time (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 focus:bg-white dark:bg-slate-950/20 dark:focus:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Pricing & Commission (9 Essential Fields Model) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                  3. Pricing & Commission (Core 5 Fields)
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Client and Lakee unit pricing, courier components, and margin. Transfer price and operational totals are auto-derived.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedPricing(!showAdvancedPricing)}
                className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {showAdvancedPricing ? (
                  <>
                    <ChevronUp size={13} />
                    <span>Hide Advanced Breakdown</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={13} />
                    <span>Show Advanced Breakdown</span>
                  </>
                )}
              </button>
            </div>

            {/* Core 5 Inputs Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {/* Field 1: Client Unit Price */}
              <div className="bg-slate-50/70 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Client Unit Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={clientUnitPrice}
                    onChange={(e) => handleClientUnitPriceChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 pl-6 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <span className="text-[9px] text-slate-400 block mt-1">Product price incl. tax</span>
              </div>

              {/* Field 2: Client Unit Courier Price */}
              <div className="bg-slate-50/70 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Client Courier Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={clientUnitCourierPrice}
                    onChange={(e) => handleClientCourierPriceChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 pl-6 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <span className="text-[9px] text-slate-400 block mt-1">₹0 if free shipping</span>
              </div>

              {/* Field 3: Lakee Unit Price */}
              <div className="bg-slate-50/70 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Lakee Unit Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={lakeeUnitPrice}
                    onChange={(e) => handleLakeeUnitPriceChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 pl-6 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <span className="text-[9px] text-slate-400 block mt-1">Cost before commission</span>
              </div>

              {/* Field 4: Lakee Courier Price */}
              <div className="bg-slate-50/70 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Lakee Courier Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={lakeeCourierPrice}
                    onChange={(e) => handleLakeeCourierPriceChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 pl-6 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <span className="text-[9px] text-slate-400 block mt-1">Lakee shipping cost</span>
              </div>

              {/* Field 5: Commission % */}
              <div className="bg-slate-50/70 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Commission % <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={commissionPercent}
                    onChange={(e) => handleCommissionPercentChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 pl-6 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <span className="text-[9px] text-slate-400 block mt-1">Margin percentage</span>
              </div>
            </div>

            {/* Live Calculation Breakdown Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50/70 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-slate-900/30 rounded-xl border border-blue-100 dark:border-blue-900/40 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Client Total (Transfer / Selling)
                </span>
                <span className="text-sm font-extrabold text-blue-700 dark:text-blue-300 font-mono">
                  ₹{((Number(clientUnitPrice) || 0) + (Number(clientUnitCourierPrice) || 0)).toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Unit: ₹{Number(clientUnitPrice) || 0} + Courier: ₹{Number(clientUnitCourierPrice) || 0}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Lakee Total (Cost)
                </span>
                <span className="text-sm font-extrabold text-slate-800 dark:text-slate-200 font-mono">
                  ₹{((Number(lakeeUnitPrice) || 0) + (Number(lakeeCourierPrice) || 0)).toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Unit: ₹{Number(lakeeUnitPrice) || 0} + Courier: ₹{Number(lakeeCourierPrice) || 0}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Net Commission Margin
                </span>
                <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                  ₹{(
                    ((Number(clientUnitPrice) || 0) + (Number(clientUnitCourierPrice) || 0)) -
                    ((Number(lakeeUnitPrice) || 0) + (Number(lakeeCourierPrice) || 0))
                  ).toFixed(2)}{' '}
                  <span className="text-xs font-semibold">({Number(commissionPercent) || 0}%)</span>
                </span>
                <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">
                  Auto-calculated margin
                </span>
              </div>
            </div>

            {/* Advanced Breakdown Collapsible */}
            {showAdvancedPricing && (
              <div className="p-4 bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Optional Operational Overrides
                </span>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Base Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={basePrice}
                      onChange={(e) => setBasePrice(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Tax Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={taxPrice}
                      onChange={(e) => setTaxPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Customer Discount
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={customerDiscount}
                      onChange={(e) => setCustomerDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Discount %
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Client Category ID
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={clientCategoryId}
                      onChange={(e) => setClientCategoryId(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Validity & Visibility */}
          <div>
            <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-3">
              4. Validity Period & Status Flags
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Valid From <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Effective Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Valid To <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-100 font-mono"
                />
              </div>
            </div>

            {/* Checkboxes */}
            <div className="flex items-center gap-6 pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isListed}
                  onChange={(e) => setIsListed(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 accent-blue-600 cursor-pointer"
                />
                <span>Is Listed</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 accent-blue-600 cursor-pointer"
                />
                <span>Is Featured</span>
              </label>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  {isEdit ? 'Saving Changes...' : 'Creating Share...'}
                </>
              ) : (
                <>
                  <Save size={14} />
                  {isEdit ? 'Save Changes' : 'Create Share'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
