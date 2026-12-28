'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ShoppingBag,
  User,
  MapPin,
  Package,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Building2,
  Search,
  ChevronDown,
  Check,
  Plus,
  Trash2,
  Layers,
  FileText,
  Sparkles,
} from 'lucide-react';
import {
  singleOrderService,
  ClientItem,
  ClientProductShareItem,
  CatalogProduct,
  CatalogSku,
  ProgramItem,
  DirectSingleOrderPayload,
  DirectSingleOrderResponse,
  DirectSingleOrderItem,
} from '@/services/singleOrder.service';
import { toast } from 'sonner';

interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: () => void;
}

export const CreateOrderModal: React.FC<CreateOrderModalProps> = ({
  isOpen,
  onClose,
  onOrderCreated,
}) => {
  // Loading states
  const [loadingClients, setLoadingClients] = useState<boolean>(false);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [loadingPrograms, setLoadingPrograms] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successResponse, setSuccessResponse] = useState<DirectSingleOrderResponse | null>(null);

  // Master Data
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [products, setProducts] = useState<ClientProductShareItem[]>([]);
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [productNameMap, setProductNameMap] = useState<Record<number, string>>({});
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [loadingCatalogProducts, setLoadingCatalogProducts] = useState<boolean>(false);

  // 1. Order Header Fields
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [businessUnitId, setBusinessUnitId] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [programName, setProgramName] = useState<string>('');
  const [clientOrderId, setClientOrderId] = useState<string>('');
  const [orderDate, setOrderDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [poNumber, setPoNumber] = useState<string>('');
  const [orderRemarks, setOrderRemarks] = useState<string>('');

  // 2. Customer Details
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerMobile, setCustomerMobile] = useState<string>('');
  const [alternateNumber, setAlternateNumber] = useState<string>('');

  // 3. Shipping Address Details
  const [shipToName, setShipToName] = useState<string>('');
  const [addressLine1, setAddressLine1] = useState<string>('');
  const [addressLine2, setAddressLine2] = useState<string>('');
  const [addressLine3, setAddressLine3] = useState<string>('');
  const [addressLine4, setAddressLine4] = useState<string>('');
  const [landmark, setLandmark] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [state, setState] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');
  const [country, setCountry] = useState<string>('India');

  // 4. Items List
  const [items, setItems] = useState<DirectSingleOrderItem[]>([
    {
      client_product_code: '',
      product_name: '',
      quantity: 1,
      unit_price: 0,
      remarks: '',
    },
  ]);

  // Searchable Client Dropdown States
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState<boolean>(false);
  const [highlightedClientIndex, setHighlightedClientIndex] = useState<number>(0);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientSearchInputRef = useRef<HTMLInputElement>(null);

  // Searchable Product Dropdown States
  const [productSearchQuery, setProductSearchQuery] = useState<string>('');
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState<boolean>(false);
  const [activeItemIndexForProduct, setActiveItemIndexForProduct] = useState<number | null>(null);
  const productDropdownRef = useRef<HTMLDivElement>(null);
  const productSearchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target as Node)) {
        setIsProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper to generate fresh order ID
  const generateNewOrderId = () => {
    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    return `ORD-${new Date().getFullYear()}-${randomSuffix}`;
  };

  // Helper to generate PO Number
  const generateNewPoNumber = () => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return `PO-${new Date().getFullYear()}-${randomSuffix}`;
  };

  // Initialize or Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setSuccessResponse(null);
      setSelectedClientId('');
      setBusinessUnitId('');
      setSelectedProgramId('');
      setProgramName('');
      setClientOrderId(generateNewOrderId());
      setPoNumber(generateNewPoNumber());
      setOrderDate(new Date().toISOString().split('T')[0]);
      setCustomerName('');
      setCustomerEmail('');
      setCustomerMobile('');
      setAlternateNumber('');
      setShipToName('');
      setAddressLine1('');
      setAddressLine2('');
      setAddressLine3('');
      setAddressLine4('');
      setLandmark('');
      setCity('');
      setState('');
      setPincode('');
      setOrderRemarks('');
      setItems([
        {
          client_product_code: '',
          product_name: '',
          quantity: 1,
          unit_price: 0,
          remarks: '',
        },
      ]);
      setProductSearchQuery('');
      setIsProductDropdownOpen(false);
      setActiveItemIndexForProduct(null);
      setCatalogProducts([]);
      loadClients();
    }
  }, [isOpen]);

  // Load clients
  const loadClients = async () => {
    setLoadingClients(true);
    try {
      const data = await singleOrderService.getClients();
      if (data && data.length > 0) {
        setClients(data);
      }
    } catch (err) {
      console.warn('Failed to fetch clients, fallback:', err);
      const fallbackClients: ClientItem[] = [
        { id: 10, clientCode: 'AXIS', clientName: 'AXIS BANK', businessUnits: [{ id: 2, clientId: 10 }] },
        { id: 34, clientCode: 'EARNEST', clientName: 'Earnest', businessUnits: [{ id: 6, clientId: 34 }] },
        { id: 35, clientCode: 'XOXODAY', clientName: 'Xoxoday', businessUnits: [{ id: 6, clientId: 35 }] },
      ];
      setClients(fallbackClients);
    } finally {
      setLoadingClients(false);
    }
  };

  // When selectedClientId changes -> reset downstream selections and load client products
  useEffect(() => {
    setBusinessUnitId('');
    setSelectedProgramId('');
    setProgramName('');
    setPrograms([]);
    if (!selectedClientId) {
      setProducts([]);
      return;
    }

    loadClientProducts(Number(selectedClientId));
  }, [selectedClientId, clients]);

  // When businessUnitId changes -> load programs
  useEffect(() => {
    setSelectedProgramId('');
    setProgramName('');
    if (!businessUnitId) {
      setPrograms([]);
      return;
    }
    loadPrograms(Number(businessUnitId));
  }, [businessUnitId]);

  // Live debounced search across catalog (min 3 chars, case-insensitive, multi-keyword)
  useEffect(() => {
    if (!isOpen) return;
    const q = productSearchQuery.trim();

    if (!q || q.length < 3) {
      setCatalogProducts([]);
      setLoadingCatalogProducts(false);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setLoadingCatalogProducts(true);
      try {
        const fetched = await singleOrderService.searchCatalogProducts(q);
        const map = new Map<string, CatalogProduct>();

        // Include matching client-shared products if any
        if (products.length > 0) {
          const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
          products.forEach((cp: any) => {
            const cpSku = cp.clientSkuCode || '';
            const cpName = productNameMap[cp.productId] || cp.productName || cp.baseProductName || '';
            const combined = `${cpSku} ${cpName}`.toLowerCase();
            if (tokens.every((t) => combined.includes(t))) {
              map.set(String(cp.productId || cpSku), {
                id: cp.productId || cp.clientShareId,
                baseProductName: cpName || `Product ${cpSku}`,
                defaultSku: cpSku,
                sellingPrice: cp.sellingPrice || cp.basePrice,
                price: cp.sellingPrice || cp.basePrice,
              } as CatalogProduct);
            }
          });
        }

        (fetched || []).forEach((p) => {
          if (p && (p.id || p.defaultSku)) {
            map.set(String(p.id || p.defaultSku), p);
          }
        });
        setCatalogProducts(Array.from(map.values()));
      } catch (err) {
        console.error('Failed to search catalog products:', err);
        setCatalogProducts([]);
      } finally {
        setLoadingCatalogProducts(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [productSearchQuery, isOpen, products, productNameMap]);

  // Fetch Products for selected client (optional legacy fallback)
  const loadClientProducts = async (cId: number) => {
    if (!cId) {
      setProducts([]);
      return;
    }
    setLoadingProducts(true);
    try {
      const prods = await singleOrderService.getClientProducts(cId);
      setProducts(prods || []);

      // Pre-map known names
      const initialMap: Record<number, string> = {};
      const missingIds: number[] = [];
      (prods || []).forEach((p: any) => {
        const directName = p.productName || p.baseProductName || p.product?.baseProductName || p.product?.productName;
        if (directName && p.productId) {
          initialMap[p.productId] = directName;
        } else if (p.productId) {
          missingIds.push(p.productId);
        }
      });
      setProductNameMap((prev) => ({ ...prev, ...initialMap }));

      if (missingIds.length > 0) {
        const unique = Array.from(new Set(missingIds)).slice(0, 30);
        Promise.all(
          unique.map(async (pId) => {
            try {
              const detail = await singleOrderService.getProductDetail(pId);
              return { id: pId, name: detail?.baseProductName || `Product #${pId}` };
            } catch {
              return { id: pId, name: `Product #${pId}` };
            }
          })
        ).then((res) => {
          setProductNameMap((prev) => {
            const upd = { ...prev };
            res.forEach((r) => { upd[r.id] = r.name; });
            return upd;
          });
        });
      }

    } catch (err) {
      console.warn('Failed to load products:', err);
      setProducts([
        { clientShareId: 19, clientId: cId, productId: 2, clientSkuCode: 'APR-ACS-AAP-0002', sellingPrice: 2157.0 },
        { clientShareId: 18, clientId: cId, productId: 1, clientSkuCode: 'APR-ACS-AAP-0001', sellingPrice: 2142.0 },
      ]);
    } finally {
      setLoadingProducts(false);
    }
  };

  const fetchProductDetail = async (pId: number, skuCode: string, itemIdx: number) => {
    try {
      const detail = await singleOrderService.getProductDetail(pId);
      if (detail && detail.baseProductName) {
        setItems((prev) => {
          const next = [...prev];
          if (next[itemIdx]) {
            next[itemIdx] = { ...next[itemIdx], product_name: detail.baseProductName };
          }
          return next;
        });
      }
    } catch {
      // Ignored fallback
    }
  };

  // Fetch Programs
  const loadPrograms = async (buId: number) => {
    setLoadingPrograms(true);
    try {
      const progList = await singleOrderService.getPrograms(buId);
      setPrograms(progList || []);
      setSelectedProgramId('');
      setProgramName('');
    } catch {
      setPrograms([]);
      setSelectedProgramId('');
      setProgramName('');
    } finally {
      setLoadingPrograms(false);
    }
  };

  // Auto-sync ship_to_name if empty when customerName changes
  useEffect(() => {
    if (customerName && !shipToName) {
      setShipToName(customerName);
    }
  }, [customerName]);

  // Filtered Client Options
  const filteredClientOptions = useMemo(() => {
    const q = clientSearchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        (c.clientName && c.clientName.toLowerCase().includes(q)) ||
        (c.clientCode && c.clientCode.toLowerCase().includes(q)) ||
        String(c.id).includes(q)
    );
  }, [clients, clientSearchQuery]);

  const selectedClient = useMemo(() => {
    return clients.find((c) => String(c.id) === String(selectedClientId));
  }, [clients, selectedClientId]);

  // Filtered Products (Searches across Product Name, SKU, and Price)
  const filteredProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p: any) => {
      const sku = (p.clientSkuCode || '').toLowerCase();
      const name = (productNameMap[p.productId] || p.productName || p.baseProductName || '').toLowerCase();
      const price = String(p.sellingPrice || p.basePrice || '');
      return sku.includes(q) || name.includes(q) || price.includes(q);
    });
  }, [products, productSearchQuery, productNameMap]);

  // Handle client select
  const handleSelectClient = (client: ClientItem) => {
    setSelectedClientId(String(client.id));
    setClientSearchQuery('');
    setIsClientDropdownOpen(false);
  };

  // Handle product select for specific item (auto-populates Product Name, Code, and Price)
  const handleSelectProduct = (prod: any, itemIdx: number) => {
    const sku = prod.clientSkuCode || `SKU-${prod.productId}`;
    const price = Number(prod.sellingPrice || prod.basePrice || 0);
    const resolvedName = prod.name || productNameMap[prod.productId] || prod.productName || prod.baseProductName || `Product ${sku}`;

    setItems((prev) => {
      const next = [...prev];
      if (next[itemIdx]) {
        next[itemIdx] = {
          ...next[itemIdx],
          client_product_code: sku,
          product_name: resolvedName,
          unit_price: price,
        };
      }
      return next;
    });

    if (prod.productId && resolvedName.startsWith('Product #')) {
      fetchProductDetail(prod.productId, sku, itemIdx);
    }
    setIsProductDropdownOpen(false);
    setActiveItemIndexForProduct(null);
    setProductSearchQuery('');
  };

  // Handle Catalog Product Select (Auto-populates Product Name, Code, and Price from Product API)
  const handleSelectCatalogProduct = async (prod: CatalogProduct, itemIdx: number) => {
    const sku = prod.defaultSku || `SKU-${prod.id}`;
    const price = Number(prod.sellingPrice || prod.basePrice || prod.price || 0);
    const prodName = prod.baseProductName || `Product ${sku}`;

    setItems((prev) => {
      const next = [...prev];
      if (next[itemIdx]) {
        next[itemIdx] = {
          ...next[itemIdx],
          client_product_code: sku,
          product_name: prodName,
          unit_price: price,
        };
      }
      return next;
    });

    setIsProductDropdownOpen(false);
    setActiveItemIndexForProduct(null);
    setProductSearchQuery('');

    // Fetch background SKUs & product details to populate price and exact SKU code
    try {
      const [skus, detail] = await Promise.all([
        singleOrderService.getProductSkus(prod.id),
        singleOrderService.getProductDetail(prod.id),
      ]);

      setItems((prev) => {
        const next = [...prev];
        if (!next[itemIdx]) return prev;
        const current = next[itemIdx];

        let updatedPrice = current.unit_price;
        let updatedSku = current.client_product_code;

        if (skus && skus.length > 0) {
          if (skus[0].skuCode) updatedSku = skus[0].skuCode;
          if (skus[0].price && (!updatedPrice || updatedPrice === 0)) {
            updatedPrice = Number(skus[0].price);
          }
        }

        if ((!updatedPrice || updatedPrice === 0) && detail?.sellingPrice) {
          updatedPrice = Number(detail.sellingPrice);
        }

        next[itemIdx] = {
          ...current,
          client_product_code: updatedSku,
          unit_price: updatedPrice,
        };
        return next;
      });
    } catch (e) {
      console.warn('Background SKU/Price fetch failed:', e);
    }
  };

  // Add Item Row
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        client_product_code: '',
        product_name: '',
        quantity: 1,
        unit_price: 0,
        remarks: '',
      },
    ]);
  };

  // Remove Item Row
  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      toast.warning('An order must contain at least one item');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Update Item Field
  const handleItemChange = (index: number, field: keyof DirectSingleOrderItem, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      if (next[index]) {
        next[index] = { ...next[index], [field]: value };
      }
      return next;
    });
  };

  // Total Order Amount
  const totalOrderAmount = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
  }, [items]);

  // Submit Handler
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!selectedClientId) {
      setErrorMessage('Please select a client');
      toast.error('Client is required');
      return;
    }

    if (!businessUnitId) {
      setErrorMessage('Please select a business unit');
      toast.error('Business Unit is required');
      return;
    }

    if (!clientOrderId.trim()) {
      setErrorMessage('Please provide a Client Order ID');
      toast.error('Client Order ID is required');
      return;
    }

    if (!customerName.trim()) {
      setErrorMessage('Customer name is required');
      toast.error('Customer name is required');
      return;
    }

    if (!customerMobile.trim()) {
      setErrorMessage('Customer mobile number is required');
      toast.error('Customer mobile is required');
      return;
    }

    if (!addressLine1.trim()) {
      setErrorMessage('Address Line 1 is required');
      toast.error('Address Line 1 is required');
      return;
    }

    if (!city.trim()) {
      setErrorMessage('City is required');
      toast.error('City is required');
      return;
    }

    if (!state.trim()) {
      setErrorMessage('State is required');
      toast.error('State is required');
      return;
    }

    if (!pincode.trim()) {
      setErrorMessage('Pincode is required');
      toast.error('Pincode is required');
      return;
    }

    if (items.length === 0 || !items[0].client_product_code.trim()) {
      setErrorMessage('Please specify at least one valid product item');
      toast.error('At least one item with product code is required');
      return;
    }

    // Build payload matching curl specification
    const primaryItem = items[0];
    const payload: DirectSingleOrderPayload = {
      client_id: Number(selectedClientId),
      business_unit_id: Number(businessUnitId),
      program_id: selectedProgramId ? Number(selectedProgramId) : null,
      program_name: programName.trim() || undefined,
      client_order_id: clientOrderId.trim(),
      order_date: orderDate || new Date().toISOString().split('T')[0],
      po_number: poNumber.trim() || undefined,
      customer_details: {
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim() || '',
        customer_mobile: customerMobile.trim(),
        alternate_number: alternateNumber.trim() || undefined,
        address_details: {
          ship_to_name: shipToName.trim() || customerName.trim(),
          address_line1: addressLine1.trim(),
          address_line2: addressLine2.trim() || '',
          address_line3: addressLine3.trim() || '',
          address_line4: addressLine4.trim() || '',
          landmark: landmark.trim() || '',
          city: city.trim(),
          state: state.trim(),
          pincode: pincode.trim(),
          country: country.trim() || 'India',
        },
      },
      product_details: {
        client_product_code: primaryItem.client_product_code.trim(),
        product_name: primaryItem.product_name.trim() || primaryItem.client_product_code.trim(),
        quantity: Number(primaryItem.quantity) || 1,
        unit_price: Number(primaryItem.unit_price) || 0,
        remarks: primaryItem.remarks?.trim() || '',
      },
      items: items.map((it) => ({
        client_product_code: it.client_product_code.trim(),
        product_name: it.product_name.trim() || it.client_product_code.trim(),
        quantity: Number(it.quantity) || 1,
        unit_price: Number(it.unit_price) || 0,
        remarks: it.remarks?.trim() || '',
      })),
      additional_info: {
        program_name: programName.trim() || undefined,
        po_number: poNumber.trim() || undefined,
        remarks: orderRemarks.trim() || undefined,
      },
    };

    setSubmitting(true);
    try {
      const response = await singleOrderService.createDirectSingleOrder(payload);
      setSuccessResponse(response);
      toast.success(response.message || 'Order created successfully!');
      if (onOrderCreated) {
        onOrderCreated();
      }
    } catch (err: any) {
      console.error('Failed to create single order:', err);
      const backendMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to create order. Please check inputs and payload.';
      setErrorMessage(backendMsg);
      toast.error(backendMsg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs animate-fadeIn">
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl bg-white shadow-2xl dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-500/20">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Create Reship Order
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct single reship order creation and immediate batch ingestion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body Scroll Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Success Summary View */}
          {successResponse ? (
            <div className="space-y-6 animate-fadeIn">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 dark:border-emerald-900/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shrink-0">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Reship Order Processed Successfully!</h3>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      {successResponse.message || 'Direct single order has been ingested into batch pipeline.'}
                    </p>
                  </div>
                </div>

                {successResponse.data && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Batch No</div>
                      <div className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                        {successResponse.data.batch_no || 'N/A'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Batch ID</div>
                      <div className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 truncate">
                        {successResponse.data.batch_id || 'N/A'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Client Order ID</div>
                      <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 truncate">
                        {successResponse.data.client_order_id || clientOrderId}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Client ID</div>
                      <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {successResponse.data.client_id || selectedClientId}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Total Items</div>
                      <div className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400 truncate">
                        {successResponse.data.total_items ?? items.length}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-slate-900/80">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
                      <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 uppercase">
                        {successResponse.data.status || 'SUCCESS'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSuccessResponse(null);
                    setClientOrderId(generateNewOrderId());
                    setPoNumber(generateNewPoNumber());
                    setItems([
                      {
                        client_product_code: '',
                        product_name: '',
                        quantity: 1,
                        unit_price: 0,
                        remarks: '',
                      },
                    ]);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Create Another Order
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs"
                >
                  Done & Close
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitOrder} className="space-y-6">

              {/* Error Alert */}
              {errorMessage && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300 animate-shake">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span className="font-semibold">{errorMessage}</span>
                </div>
              )}

              {/* SECTION 1: CLIENT & ORDER IDENTIFICATION */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4.5 dark:border-slate-800 dark:bg-slate-800/30 space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200/60 pb-2.5 dark:border-slate-700/60 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  <span>1. Client & Order Identification</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  
                  {/* Client Selector (Searchable) */}
                  <div className="relative" ref={clientDropdownRef}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Client <span className="text-red-500">*</span>
                    </label>
                    <div
                      onClick={() => {
                        setIsClientDropdownOpen(!isClientDropdownOpen);
                        setTimeout(() => clientSearchInputRef.current?.focus(), 100);
                      }}
                      className="flex h-9 w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-emerald-500 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 shadow-2xs"
                    >
                      <span className="truncate">
                        {selectedClient ? `${selectedClient.clientName} (${selectedClient.clientCode || selectedClient.id})` : '-- Select Client --'}
                      </span>
                      <ChevronDown size={14} className="text-slate-400 shrink-0 ml-1" />
                    </div>

                    {isClientDropdownOpen && (
                      <div className="absolute left-0 top-full z-50 mt-1 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900 animate-in fade-in zoom-in-95">
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            ref={clientSearchInputRef}
                            type="text"
                            value={clientSearchQuery}
                            onChange={(e) => setClientSearchQuery(e.target.value)}
                            placeholder="Search client name/code..."
                            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          />
                        </div>

                        <div className="max-h-48 overflow-y-auto space-y-1 scrollbar-thin">
                          {filteredClientOptions.length === 0 ? (
                            <div className="p-3 text-center text-xs text-slate-400">No client found</div>
                          ) : (
                            filteredClientOptions.map((c) => {
                              const isSelected = String(c.id) === String(selectedClientId);
                              return (
                                <div
                                  key={c.id}
                                  onClick={() => handleSelectClient(c)}
                                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-50 text-emerald-800 font-bold dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'hover:bg-slate-100 text-slate-700 dark:hover:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  <span className="truncate">{c.clientName} ({c.clientCode || c.id})</span>
                                  {isSelected && <Check size={13} className="text-emerald-600 shrink-0" />}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Business Unit Selector */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Business Unit <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={businessUnitId}
                      onChange={(e) => setBusinessUnitId(e.target.value)}
                      disabled={!selectedClientId}
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 disabled:opacity-50"
                    >
                      <option value="">-- Select Business Unit --</option>
                      {selectedClient?.businessUnits?.map((bu) => (
                        <option key={bu.id} value={bu.id}>
                          {bu.unitName || bu.unitCode || `BU #${bu.id}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Program Selector */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Program Channel
                    </label>
                    <select
                      value={selectedProgramId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedProgramId(val);
                        const match = programs.find((p) => String(p.id) === val);
                        if (match) {
                          setProgramName(match.programName || match.programCode || '');
                        } else {
                          setProgramName('');
                        }
                      }}
                      disabled={!businessUnitId}
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 disabled:opacity-50"
                    >
                      <option value="">-- Select Program Channel --</option>
                      {programs.map((prog) => (
                        <option key={prog.id} value={prog.id}>
                          {prog.programName || prog.programCode}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Client Order ID */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Client Order ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={clientOrderId}
                      onChange={(e) => setClientOrderId(e.target.value)}
                      placeholder="e.g. ORD-2026-00123"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  {/* Order Date */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Order Date <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={orderDate}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  {/* PO Number */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      PO Number
                    </label>
                    <input
                      type="text"
                      value={poNumber}
                      onChange={(e) => setPoNumber(e.target.value)}
                      placeholder="e.g. PO-2026-99"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                </div>
              </div>

              {/* SECTION 2: CUSTOMER & DELIVERY DETAILS */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4.5 dark:border-slate-800 dark:bg-slate-800/30 space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200/60 pb-2.5 dark:border-slate-700/60 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <User className="h-4 w-4 text-blue-600" />
                  <span>2. Customer & Delivery Address Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Customer Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Janakiram Chandra"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Mobile Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={customerMobile}
                      onChange={(e) => setCustomerMobile(e.target.value)}
                      placeholder="e.g. 9949913577"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="e.g. customer@example.com"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Alternate Mobile
                    </label>
                    <input
                      type="tel"
                      value={alternateNumber}
                      onChange={(e) => setAlternateNumber(e.target.value)}
                      placeholder="Optional phone number"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Ship To Name (Recipient)
                    </label>
                    <input
                      type="text"
                      value={shipToName}
                      onChange={(e) => setShipToName(e.target.value)}
                      placeholder="Recipient full name"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Address Line 1 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      placeholder="House/Flat No, Building, Street"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Address Line 2
                    </label>
                    <input
                      type="text"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      placeholder="Area, Colony, Sector"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Landmark
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Nearby landmark"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Pincode <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="e.g. 533003"
                      maxLength={6}
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Kakinada / Hyderabad"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      State <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      placeholder="e.g. Andhra Pradesh"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="India"
                      className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                </div>
              </div>

              {/* SECTION 3: PRODUCTS & ORDER ITEMS */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4.5 dark:border-slate-800 dark:bg-slate-800/30 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5 dark:border-slate-700/60">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Package className="h-4 w-4 text-purple-600" />
                    <span>3. Ordered Product Details & Items</span>
                    <span className="rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 px-2 py-0.5 text-[10px] font-bold">
                      {items.length} {items.length === 1 ? 'Item' : 'Items'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-700 hover:bg-purple-100 dark:border-purple-900 dark:bg-purple-950/50 dark:text-purple-300 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Plus size={13} />
                    <span>Add Another Item</span>
                  </button>
                </div>

                {/* Items Table / Row Editor */}
                <div className="space-y-3">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-900/90 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Item #{idx + 1} {idx === 0 && <span className="text-emerald-600 font-bold ml-1">(Primary Product Details)</span>}
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                        
                        {/* 1. FIRST: Search & Select Product (From /prod/products matching Create Client Share popup) */}
                        <div className="sm:col-span-2 lg:col-span-5 relative" ref={activeItemIndexForProduct === idx ? productDropdownRef : null}>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center justify-between">
                            <span className="flex items-center gap-1">
                              Search & Select Product <span className="text-red-500">*</span>
                            </span>
                            {loadingCatalogProducts && activeItemIndexForProduct === idx && (
                              <span className="text-[9px] text-emerald-600 flex items-center gap-1 font-semibold">
                                <Loader2 size={10} className="animate-spin" /> Searching...
                              </span>
                            )}
                          </label>
                          <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              required
                              placeholder="Type name or SKU to search products..."
                              value={activeItemIndexForProduct === idx && isProductDropdownOpen ? productSearchQuery : item.product_name}
                              onChange={(e) => {
                                const val = e.target.value;
                                handleItemChange(idx, 'product_name', val);
                                setProductSearchQuery(val);
                                setActiveItemIndexForProduct(idx);
                                setIsProductDropdownOpen(true);
                              }}
                              onFocus={() => {
                                setActiveItemIndexForProduct(idx);
                                setProductSearchQuery(item.product_name || '');
                                setIsProductDropdownOpen(true);
                              }}
                              className="h-8.5 w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white font-medium"
                            />
                            {loadingCatalogProducts && activeItemIndexForProduct === idx ? (
                              <Loader2 size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-emerald-500" />
                            ) : item.product_name ? (
                              <button
                                type="button"
                                title="Clear product"
                                onClick={() => {
                                  handleItemChange(idx, 'product_name', '');
                                  handleItemChange(idx, 'client_product_code', '');
                                  handleItemChange(idx, 'unit_price', 0);
                                  setProductSearchQuery('');
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            ) : null}
                          </div>

                          {/* Dropdown Options */}
                          {isProductDropdownOpen && activeItemIndexForProduct === idx && (
                            <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-[320px] max-w-[480px] max-h-56 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 scrollbar-thin">
                              {loadingCatalogProducts ? (
                                <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                                  <Loader2 size={15} className="animate-spin text-emerald-500" />
                                  Searching products...
                                </div>
                              ) : !productSearchQuery.trim() ? (
                                <div className="p-4 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-1.5">
                                  <Search size={16} className="text-slate-300 dark:text-slate-600" />
                                  <span>Type product name or SKU to search...</span>
                                </div>
                              ) : catalogProducts.length > 0 ? (
                                catalogProducts.map((prod) => {
                                  const isSelected = item.client_product_code === prod.defaultSku;
                                  return (
                                    <button
                                      key={`prod-opt-${prod.id}-${prod.defaultSku || ''}`}
                                      type="button"
                                      onClick={() => handleSelectCatalogProduct(prod, idx)}
                                      className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 truncate flex flex-col gap-0.5 transition-colors cursor-pointer ${
                                        isSelected ? 'bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200' : ''
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <p className="font-semibold text-slate-800 dark:text-slate-100 truncate mr-2">{prod.baseProductName}</p>
                                        {(prod.sellingPrice || prod.price) ? (
                                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                                            ₹{prod.sellingPrice || prod.price}
                                          </span>
                                        ) : null}
                                      </div>
                                      <div className="flex items-center justify-between text-[10px] text-blue-600 dark:text-blue-400 font-mono">
                                        <span>SKU: {prod.defaultSku}</span>
                                        {isSelected && <Check size={12} className="text-emerald-600 ml-2" />}
                                      </div>
                                    </button>
                                  );
                                })
                              ) : (
                                <div className="p-4 text-center text-xs text-slate-400">
                                  No products found matching &quot;{productSearchQuery}&quot;
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 2. SECOND: Quantity */}
                        <div className="lg:col-span-1">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Qty <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                            className="h-8.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 text-center text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            required
                          />
                        </div>

                        {/* 3. THIRD: Product Code */}
                        <div className="sm:col-span-2 lg:col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Product Code <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={item.client_product_code}
                            onChange={(e) => handleItemChange(idx, 'client_product_code', e.target.value)}
                            placeholder="e.g. CPL-ACS-KMS-0084"
                            className="h-8.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            required
                          />
                        </div>

                        {/* 4. FOURTH: Unit Price */}
                        <div className="lg:col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) => handleItemChange(idx, 'unit_price', parseFloat(e.target.value) || 0)}
                            className="h-8.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 text-right text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                        </div>

                        {/* 5. FIFTH: Item Remarks */}
                        <div className="sm:col-span-2 lg:col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Item Remarks
                          </label>
                          <input
                            type="text"
                            value={item.remarks}
                            onChange={(e) => handleItemChange(idx, 'remarks', e.target.value)}
                            placeholder="Optional note"
                            className="h-8.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                        </div>

                      </div>
                    </div>
                  ))}
                </div>

                {/* Total Summary Strip */}
                <div className="flex items-center justify-between rounded-xl bg-slate-100 p-3 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>Total Calculated Items: {items.reduce((acc, it) => acc + (it.quantity || 1), 0)} unit(s)</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                    Total: ₹{totalOrderAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* SECTION 4: ADDITIONAL INFO & REMARKS */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4.5 dark:border-slate-800 dark:bg-slate-800/30 space-y-3">
                <div className="flex items-center gap-2 border-b border-slate-200/60 pb-2.5 dark:border-slate-700/60 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <FileText className="h-4 w-4 text-amber-600" />
                  <span>4. Additional Order Information</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Order Remarks / Additional Notes
                  </label>
                  <input
                    type="text"
                    value={orderRemarks}
                    onChange={(e) => setOrderRemarks(e.target.value)}
                    placeholder="e.g. Expedited dispatch, special packaging required"
                    className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition-all cursor-pointer shadow-md shadow-emerald-500/20 active:scale-95 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Submitting Order...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>Create Order Now</span>
                    </>
                  )}
                </button>
              </div>

            </form>
          )}

        </div>

      </div>
    </div>
  );
};
