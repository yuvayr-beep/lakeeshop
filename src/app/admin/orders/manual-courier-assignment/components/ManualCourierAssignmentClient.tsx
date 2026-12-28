'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Truck,
  Search,
  RefreshCw,
  AlertCircle,
  Loader2,
  Package,
  User,
  MapPin,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Send,
  Sparkles,
  Clock,
  Building2,
  Tag,
  Layers,
  ChevronDown,
  Check,
  X,
} from 'lucide-react';
import {
  manualCourierAssignService,
  OrderLookupDetails,
  CourierServiceItem,
  SingleCourierAssignItem,
} from '@/services/manualCourierAssign.service';
import { toast } from 'sonner';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
} from '@/services/statusCheckReport.service';

const KNOWN_COURIERS: Record<string, string> = {
  DLRY: 'Delhivery',
  DELHIVERY: 'Delhivery',
  DLRY_SURFACE: 'Delhivery',
  DLRY_DP: 'Delhivery',
  BLUEDART: 'Blue Dart',
  BLUEDART_EXPRESS: 'Blue Dart',
  EXPRESSBEES: 'Xpressbees',
  EXPRESSBEES_SURFACE: 'Xpressbees',
  ECOM: 'Ecom Express',
  ECOM_EXPRESS: 'Ecom Express',
  SHADOWFAX: 'Shadowfax',
  DTDC: 'DTDC',
  EKART: 'Ekart',
};

export default function ManualCourierAssignmentClient() {
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [loadingLookup, setLoadingLookup] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string>('');
  const [orderDetails, setOrderDetails] = useState<OrderLookupDetails | null>(null);

  // Courier Services master list from GET /courier/services?status=all
  const [courierServices, setCourierServices] = useState<CourierServiceItem[]>([]);
  const [courierPartners, setCourierPartners] = useState<any[]>([]);
  const [loadingCouriers, setLoadingCouriers] = useState<boolean>(true);
  const [selectedCourierServiceId, setSelectedCourierServiceId] = useState<number | null>(null);

  const fetchCourierData = useCallback(async () => {
    setLoadingCouriers(true);
    try {
      const [servicesData, partnersData] = await Promise.allSettled([
        manualCourierAssignService.getCourierServices('all'),
        manualCourierAssignService.getCourierPartners(),
      ]);

      if (partnersData.status === 'fulfilled' && Array.isArray(partnersData.value)) {
        setCourierPartners(partnersData.value);
      }

      if (servicesData.status === 'fulfilled' && Array.isArray(servicesData.value)) {
        const sorted = [...servicesData.value].sort((a, b) =>
          (a.serviceName || a.serviceCode || '').localeCompare(b.serviceName || b.serviceCode || '')
        );
        setCourierServices(sorted);
      }
    } catch (err) {
      console.error('Failed to load courier services:', err);
    } finally {
      setLoadingCouriers(false);
    }
  }, []);

  useEffect(() => {
    fetchCourierData();
  }, [fetchCourierData]);

  const partnerMap = useMemo(() => {
    const map: Record<string, string> = {};
    courierPartners.forEach((cp: any) => {
      if (cp.id && cp.courierName) {
        map[String(cp.id)] = cp.courierName;
      }
      if (cp.courierCode && cp.courierName) {
        map[String(cp.courierCode).toUpperCase()] = cp.courierName;
      }
    });
    return map;
  }, [courierPartners]);

  // Helper to get courier partner name for a service code
  const getCourierNameForService = useCallback(
    (sc: any, codeVal: string): string => {
      const direct = sc.courierName || sc.courier_name || sc.partnerName || sc.courier?.courierName;
      if (direct) return String(direct).trim();

      if (sc.courierId && partnerMap[String(sc.courierId)]) {
        return partnerMap[String(sc.courierId)];
      }

      if (sc.courierCode && partnerMap[String(sc.courierCode).toUpperCase()]) {
        return partnerMap[String(sc.courierCode).toUpperCase()];
      }

      const prefix = codeVal ? codeVal.split('_')[0].toUpperCase() : '';
      if (prefix && partnerMap[prefix]) {
        return partnerMap[prefix];
      }

      if (codeVal && KNOWN_COURIERS[codeVal.toUpperCase()]) {
        return KNOWN_COURIERS[codeVal.toUpperCase()];
      }
      if (prefix && KNOWN_COURIERS[prefix]) {
        return KNOWN_COURIERS[prefix];
      }

      if (sc.serviceName) {
        return String(sc.serviceName).trim();
      }

      return '';
    },
    [partnerMap]
  );

  // Order Status Details from POST /order/executions/status-check
  const [orderStatusDetails, setOrderStatusDetails] = useState<StatusCheckReportDetails | null>(
    null
  );
  const [loadingStatusDetails, setLoadingStatusDetails] = useState<boolean>(false);

  // Product Details & Preferred Shipment Mode from GET /prod/products/{sku}
  const [productDetails, setProductDetails] = useState<any | null>(null);
  const [preferredShipmentMode, setPreferredShipmentMode] = useState<string>('');
  const [loadingProductDetails, setLoadingProductDetails] = useState<boolean>(false);

  // Active Pincode for serviceable lookup
  const [currentPincode, setCurrentPincode] = useState<string>('533003');

  // Serviceable Couriers for Pincode (GET /courier/serviceable-pincodes?pincode={zip}&offset=0)
  const [serviceableCouriers, setServiceableCouriers] = useState<any[]>([]);
  const [loadingServiceable, setLoadingServiceable] = useState<boolean>(false);
  const [selectedServiceableIndex, setSelectedServiceableIndex] = useState<string>('');

  // Ship Modes list fetched dynamically from GET /courier/services/courier/{courierId}
  const [availableShipModes, setAvailableShipModes] = useState<any[]>([]);
  const [loadingShipModes, setLoadingShipModes] = useState<boolean>(false);

  // Form Fields for Manual Courier Assignment
  const [selectedCourierCode, setSelectedCourierCode] = useState<string>('');
  const [selectedShipMode, setSelectedShipMode] = useState<string>('');
  const [awbNoInput, setAwbNoInput] = useState<string>('');
  const [submittingAssign, setSubmittingAssign] = useState<boolean>(false);

  // Searchable Courier Combobox States
  const [isCourierDropdownOpen, setIsCourierDropdownOpen] = useState<boolean>(false);
  const [courierSearchQuery, setCourierSearchQuery] = useState<string>('');
  const courierDropdownRef = useRef<HTMLDivElement>(null);

  // Close combobox on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        courierDropdownRef.current &&
        !courierDropdownRef.current.contains(event.target as Node)
      ) {
        setIsCourierDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  interface CourierOption {
    id: number;
    code: string;
    name: string;
    shipMode?: string;
    partnerName?: string;
    isBlocked?: boolean;
    status?: boolean;
    raw?: any;
  }

  // Filtered Serviceable Couriers based on preferredShipmentMode (e.g. SURFACE or DP)
  const displayedServiceableCouriers = useMemo(() => {
    if (!preferredShipmentMode) {
      return serviceableCouriers;
    }
    const targetMode = preferredShipmentMode.trim().toUpperCase();
    return serviceableCouriers.filter((item: any) => {
      const mode = String(item.serviceType || item.shipMode || '').trim().toUpperCase();
      return mode === targetMode;
    });
  }, [serviceableCouriers, preferredShipmentMode]);

  // Compute available courier options from courierServices (GET /courier/services?status=all)
  // Lists courier services filtered by preferredShipmentMode (if present)
  const courierOptions: CourierOption[] = useMemo(() => {
    let sourceServices = courierServices;

    // Filter by preferredShipmentMode (e.g. SURFACE or DP)
    if (preferredShipmentMode) {
      const targetMode = preferredShipmentMode.trim().toUpperCase();
      sourceServices = courierServices.filter((cs: CourierServiceItem) => {
        const mode = String(cs.serviceType || cs.shipMode || '').trim().toUpperCase();
        return mode === targetMode;
      });
    }

    if (sourceServices.length > 0) {
      return sourceServices.map((cs: CourierServiceItem) => {
        const codeVal = cs.serviceCode || `SERVICE_${cs.id}`;
        const partner =
          cs.courierId && partnerMap[String(cs.courierId)]
            ? partnerMap[String(cs.courierId)]
            : '';
        const nameVal = cs.serviceName || partner || codeVal;
        const isBlocked = cs.status === false;
        return {
          id: cs.id,
          code: codeVal,
          name: nameVal,
          shipMode: cs.serviceType || '',
          partnerName: partner,
          isBlocked,
          status: cs.status,
          raw: cs,
        };
      });
    }

    // Fallback if courierServices is still loading or empty
    let scList = serviceableCouriers;
    if (preferredShipmentMode) {
      const targetMode = preferredShipmentMode.trim().toUpperCase();
      scList = serviceableCouriers.filter((sc: any) => {
        const mode = String(sc.serviceType || sc.shipMode || '').trim().toUpperCase();
        return mode === targetMode;
      });
    }

    if (scList.length > 0) {
      return scList.map((sc: any, idx: number) => {
        const codeVal = sc.serviceCode || sc.courierCode || `SERVICE_${sc.id || idx}`;
        const courierName = getCourierNameForService(sc, codeVal);
        const mode = sc.shipMode || sc.serviceType || '';
        const isBlocked = sc.status === false || sc.active === false;
        return {
          id: sc.serviceId || sc.id || idx,
          code: codeVal,
          name: courierName,
          shipMode: mode,
          isBlocked,
          status: sc.status,
          raw: sc,
        };
      });
    }

    return [];
  }, [courierServices, serviceableCouriers, partnerMap, getCourierNameForService, preferredShipmentMode]);

  // Synchronize ship mode and validate selected courier whenever preferredShipmentMode changes
  useEffect(() => {
    if (preferredShipmentMode) {
      setSelectedShipMode(preferredShipmentMode);
      if (selectedCourierServiceId || selectedCourierCode) {
        const stillValid = courierOptions.some(
          (opt) => opt.id === selectedCourierServiceId || opt.code === selectedCourierCode
        );
        if (!stillValid) {
          setSelectedCourierServiceId(null);
          setSelectedCourierCode('');
        }
      }
    }
  }, [preferredShipmentMode, courierOptions, selectedCourierServiceId, selectedCourierCode]);

  // Counts for active and blocked couriers
  const activeCouriersCount = useMemo(
    () => courierOptions.filter((c) => !c.isBlocked).length,
    [courierOptions]
  );
  const blockedCouriersCount = useMemo(
    () => courierOptions.filter((c) => c.isBlocked).length,
    [courierOptions]
  );

  // Selected Option object
  const selectedOption = useMemo(() => {
    if (selectedCourierServiceId) {
      const matchById = courierOptions.find((opt) => opt.id === selectedCourierServiceId);
      if (matchById) return matchById;
    }
    return courierOptions.find((opt) => opt.code === selectedCourierCode);
  }, [courierOptions, selectedCourierServiceId, selectedCourierCode]);

  // Filtered Options by search query (supports code, name, partner, shipMode, and 'blocked' / 'active' keywords)
  const filteredCourierOptions = useMemo(() => {
    const q = courierSearchQuery.trim().toLowerCase();
    if (!q) return courierOptions;
    return courierOptions.filter((opt) => {
      const matchCode = opt.code.toLowerCase().includes(q);
      const matchName = opt.name.toLowerCase().includes(q);
      const matchPartner = opt.partnerName ? opt.partnerName.toLowerCase().includes(q) : false;
      const matchShipMode = opt.shipMode ? opt.shipMode.toLowerCase().includes(q) : false;
      const matchStatus = opt.isBlocked ? 'blocked'.includes(q) : 'active'.includes(q);
      return matchCode || matchName || matchPartner || matchShipMode || matchStatus;
    });
  }, [courierOptions, courierSearchQuery]);

  const handleSelectCourier = (opt: CourierOption) => {
    setSelectedCourierServiceId(opt.id);
    setSelectedCourierCode(opt.code);
    setCourierSearchQuery('');
    setIsCourierDropdownOpen(false);

    const explicitMode = String(opt.shipMode || opt.raw?.serviceType || '')
      .trim()
      .toUpperCase();
    if (explicitMode) {
      setSelectedShipMode(explicitMode);
    }

    // If courier partner has an ID, fetch its specific services/ship modes
    const partnerId = opt.raw?.courierId;
    if (partnerId) {
      fetchShipModesForCourierId(partnerId, opt.id, explicitMode);
    }
  };

  // Combined Ship Mode options for selected courier
  const shipModeOptions = useMemo(() => {
    const modes = new Set<string>();

    if (selectedShipMode) {
      modes.add(selectedShipMode.toUpperCase());
    }

    // 1. Modes from courier's specific services (fetched from /courier/services/courier/{id})
    availableShipModes.forEach((s: any) => {
      const mode = s.shipMode || s.serviceType || s.serviceCode;
      if (mode && typeof mode === 'string') modes.add(mode.toUpperCase());
    });

    // 2. Modes from courier services list
    courierServices.forEach((cs) => {
      const mode = cs.serviceType;
      if (mode && typeof mode === 'string') modes.add(mode.toUpperCase());
    });

    // 3. Modes from serviceable couriers for destination pincode
    serviceableCouriers.forEach((sc: any) => {
      const mode = sc.shipMode || sc.serviceType;
      if (mode && typeof mode === 'string') modes.add(mode.toUpperCase());
    });

    // 4. Fallback standard logistics modes
    ['SURFACE', 'DP', 'AIR', 'EXPRESS', 'STANDARD', 'SAME_DAY'].forEach((m) => modes.add(m));

    return Array.from(modes);
  }, [selectedShipMode, availableShipModes, courierServices, serviceableCouriers]);

  // Animation & Progress states for Option A loader modal
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [truckState, setTruckState] = useState<'idle' | 'driving' | 'scanned' | 'dispatched'>(
    'idle'
  );
  const [statusMessageText, setStatusMessageText] = useState<string>('');

  // ---------------------------------------------------------------------------
  // FETCH SERVICEABLE COURIERS FOR GIVEN PINCODE (default 533003)
  // ---------------------------------------------------------------------------
  const fetchServiceableCouriers = useCallback(async (pincode: string) => {
    const pin = pincode?.trim() || '533003';
    setLoadingServiceable(true);
    try {
      const list = await manualCourierAssignService.getServiceableCouriersByPincode(pin);
      const eligible = list.filter((item: any) => item.status !== false);
      setServiceableCouriers(eligible);
    } catch (svcErr) {
      console.warn('Failed to fetch serviceable couriers for pincode:', pin, svcErr);
    } finally {
      setLoadingServiceable(false);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // FETCH SHIP MODES VIA GET /courier/services/courier/{courierId}
  // ---------------------------------------------------------------------------
  const fetchShipModesForCourierId = useCallback(
    async (courierId: number, selectedServiceId?: number | null, explicitMode?: string) => {
      if (!courierId) return;
      setLoadingShipModes(true);
      try {
        const services = await manualCourierAssignService.getCourierServicesByPartnerId(courierId);
        setAvailableShipModes(services || []);
        if (services && services.length > 0) {
          const matchedService = selectedServiceId
            ? services.find((s: any) => Number(s.id) === Number(selectedServiceId))
            : undefined;
          const resolvedMode =
            matchedService?.shipMode ||
            matchedService?.serviceType ||
            explicitMode ||
            services[0].shipMode ||
            services[0].serviceType ||
            services[0].serviceCode;
          if (resolvedMode) {
            setSelectedShipMode(String(resolvedMode).trim().toUpperCase());
          }
        }
      } catch (err) {
        // Quiet fail fallback
      } finally {
        setLoadingShipModes(false);
      }
    },
    []
  );

  // ---------------------------------------------------------------------------
  // SEARCH ORDER LOOKUP DETAILS & FETCH PINCODE SERVICEABLE COURIERS
  // ---------------------------------------------------------------------------
  const handleSearchLookup = useCallback(
    async (searchQuery?: string) => {
      const query = (searchQuery !== undefined ? searchQuery : identifierInput).trim();
      if (!query) {
        toast.error('Please enter a valid reference identifier.');
        return;
      }

      setLoadingLookup(true);
      setLookupError('');
      setOrderDetails(null);
      setOrderStatusDetails(null);
      setProductDetails(null);
      setPreferredShipmentMode('');
      setServiceableCouriers([]);
      setAvailableShipModes([]);
      setSelectedCourierServiceId(null);
      setSelectedServiceableIndex('');
      setSelectedCourierCode('');
      setSelectedShipMode('');
      setCourierSearchQuery('');
      setIsCourierDropdownOpen(false);

      try {
        const data = await manualCourierAssignService.getOrderLookupDetails(query);
        if (data && data.execution_id) {
          setOrderDetails(data);

          if (data.courier_awb_no) {
            setAwbNoInput(data.courier_awb_no);
          }

          toast.success('Order details retrieved successfully!');

          // 1. Fetch current order status information from Status Check API (POST /order/executions/status-check)
          const statusIdentifier = data.execution_ref_no || data.order_ref_no || query;
          if (statusIdentifier) {
            setLoadingStatusDetails(true);
            statusCheckReportService
              .getStatusCheckDetails(statusIdentifier)
              .then(async (statusRes) => {
                if (statusRes) {
                  setOrderStatusDetails(statusRes);

                  // Extract productCode and fetch product details by SKU (GET /prod/products/{productCode})
                  const prodCode =
                    statusRes.productCode ||
                    (data as any)?.product_code ||
                    (data as any)?.productCode;

                  if (prodCode) {
                    setLoadingProductDetails(true);
                    try {
                      const prodData = await manualCourierAssignService.getProductBySku(prodCode);
                      if (prodData) {
                        setProductDetails(prodData);
                        const prefMode = prodData.preferredShipmentMode;
                        if (prefMode && typeof prefMode === 'string') {
                          const normalizedMode = prefMode.trim().toUpperCase();
                          setPreferredShipmentMode(normalizedMode);
                          setSelectedShipMode(normalizedMode);
                        }
                      }
                    } catch (prodErr) {
                      console.warn('Failed to fetch product details for productCode:', prodCode, prodErr);
                    } finally {
                      setLoadingProductDetails(false);
                    }
                  }
                }
              })
              .catch((err) => {
                console.warn('Status check API call failed:', err);
              })
              .finally(() => {
                setLoadingStatusDetails(false);
              });
          }

          // 2. Fetch Eligible Serviceable Couriers by Pincode (default: order zip or 533003)
          const targetZip = data.zip || data.shipment_address_zip || '533003';
          setCurrentPincode(targetZip);
          fetchServiceableCouriers(targetZip);
        } else {
          setLookupError(`No order details found for identifier "${query}".`);
          toast.error(`No order found for "${query}".`);
        }
      } catch (err: any) {
        const errMsg =
          err.response?.data?.message || err.message || 'Failed to retrieve order details.';
        setLookupError(errMsg);
        toast.error(errMsg);
      } finally {
        setLoadingLookup(false);
      }
    },
    [identifierInput]
  );

  // ---------------------------------------------------------------------------
  // EXPRESS TRUCK ANIMATION HELPER (OPTION A)
  // ---------------------------------------------------------------------------
  const launchTruckStep = () => {
    setTruckState('driving');
    setTimeout(() => {
      setTruckState('scanned');
      setTimeout(() => {
        setTruckState('dispatched');
        setTimeout(() => {
          setTruckState('idle');
        }, 500);
      }, 600);
    }, 400);
  };

  // ---------------------------------------------------------------------------
  // SUBMIT SINGLE MANUAL COURIER ASSIGNMENT (POST /order/execution/courier-assignment/single)
  // ---------------------------------------------------------------------------
  const handleManualCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetails?.execution_id) {
      toast.error('No valid execution ID available. Please search an order first.');
      return;
    }
    const serviceId = selectedCourierServiceId || selectedOption?.id || selectedOption?.raw?.id;
    if (!serviceId) {
      toast.error('Please select a Courier Code / Partner.');
      return;
    }

    const effectiveShipMode = String(
      selectedOption?.shipMode ||
        selectedOption?.raw?.serviceType ||
        selectedShipMode ||
        preferredShipmentMode ||
        ''
    )
      .trim()
      .toUpperCase();

    setSubmittingAssign(true);
    setProgressPercent(25);
    setStatusMessageText('Validating Package Consistency & Courier Service ID...');
    launchTruckStep();

    const payload: SingleCourierAssignItem[] = [
      {
        executionId: Number(orderDetails.execution_id),
        courierServiceId: Number(serviceId),
        shipMode: effectiveShipMode,
        ...(awbNoInput.trim() ? { awbNo: awbNoInput.trim() } : {}),
      },
    ];

    try {
      setTimeout(() => {
        setProgressPercent(65);
        setStatusMessageText('Posting Direct Manual Courier Override...');
        launchTruckStep();
      }, 500);

      const response = await manualCourierAssignService.submitSingleCourierAssignment(payload);

      // Check inner item success status inside response.data array
      const dataArray = Array.isArray(response?.data)
        ? response.data
        : response?.data
          ? [response.data]
          : [];

      const failedItems = dataArray.filter(
        (item: any) => item && (item.success === false || item.success === 'false')
      );

      if (response?.success === false || failedItems.length > 0) {
        const errorReasons = failedItems
          .map((item: any) => item.reason || item.message)
          .filter(Boolean);

        const errorMsg =
          errorReasons.length > 0
            ? errorReasons.join('; ')
            : response?.message || 'Failed to manually assign courier.';

        setSubmittingAssign(false);
        setProgressPercent(0);
        toast.error(errorMsg);
        return;
      }

      setProgressPercent(100);
      setStatusMessageText('Manual Courier Override Assigned Successfully! 🎉');
      launchTruckStep();

      const msg =
        response?.message && response.message !== 'Success'
          ? response.message
          : 'Manual courier assigned successfully!';

      setTimeout(() => {
        toast.success(msg);
        setSubmittingAssign(false);
        setProgressPercent(0);
        // Refresh lookup details to show updated assignment
        handleSearchLookup();
      }, 1000);
    } catch (err: any) {
      console.error('Manual Courier Assignment Submission Error:', err);
      setSubmittingAssign(false);
      setProgressPercent(0);
      const errMsg =
        err.response?.data?.data?.[0]?.reason ||
        err.response?.data?.message ||
        err.message ||
        'Failed to manually assign courier.';
      toast.error(errMsg);
    }
  };

  // Format Helpers
  const formatDateDisplay = (dateStr?: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* =================================================================== */}
      {/* IDENTIFIER SEARCH CARD */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Searches Execution Ref, Pack Ref, AWB No, Order Ref, Client Order No, PO No
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearchLookup();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              type="text"
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder="LK007505854_0001"
              className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 pl-10 pr-4 py-2.5 text-xs font-semibold focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:text-white transition-all shadow-2xs"
            />
          </div>

          <button
            type="submit"
            disabled={loadingLookup}
            className="h-10 px-6 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-amber-500/20 shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loadingLookup ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            <span>Search Order</span>
          </button>
        </form>
      </div>

      {/* =================================================================== */}
      {/* SEARCH RESULT CONTENT */}
      {/* =================================================================== */}
      {loadingLookup ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-16 text-center text-slate-400 space-y-3">
          <RefreshCw size={36} className="animate-spin text-amber-500 mx-auto" />
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Retrieving order details & pincode serviceability...
          </p>
        </div>
      ) : lookupError ? (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-3xl p-8 text-center text-red-600 dark:text-red-400 space-y-2">
          <AlertCircle size={36} className="mx-auto text-red-500" />
          <p className="text-xs font-bold">{lookupError}</p>
        </div>
      ) : orderDetails ? (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* GRID OF DETAILS CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* 1. ORDER DETAILS */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs font-bold text-slate-800 dark:text-slate-100">
                <FileText className="text-amber-500" size={18} />
                <span>Order Details</span>
              </div>
              <div className="space-y-2 text-xs font-medium">
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">PO Number:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {orderDetails.po_number || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Execution Ref:</span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {orderDetails.execution_ref_no || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Order Ref:</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {orderDetails.order_ref_no || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Client Order No:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {orderDetails.client_order_no || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Client Name:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {orderDetails.client_name || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Pack Ref No:</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {orderDetails.pack_ref_no || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5 items-center">
                  <span className="text-slate-400">Pack Status:</span>
                  <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-900">
                    {orderDetails.pack_status || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Order Date:</span>
                  <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {orderDetails.order_date || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Processed At:</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatDateDisplay(orderDetails.order_processed_date)}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Created At:</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatDateDisplay(orderDetails.execution_created_at)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-[11px]">
                  <span className="text-slate-400">Flags:</span>
                  <div className="flex gap-1.5 font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Alt: {orderDetails.is_alternate || 'N'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Pre: {orderDetails.is_preorder || 'N'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Split: {orderDetails.is_split || 'N'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. CUSTOMER DETAILS */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs font-bold text-slate-800 dark:text-slate-100">
                <User className="text-blue-500" size={18} />
                <span>Customer Details</span>
              </div>
              <div className="space-y-3 text-xs font-medium">
                <div>
                  <span className="text-[11px] text-slate-400 block mb-0.5">Person to Deliver</span>
                  <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {orderDetails.person_to_deliver || 'N/A'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block mb-0.5">Mobile Number</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {orderDetails.mobile || 'N/A'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block mb-0.5">Email Address</span>
                  <p className="font-mono text-slate-700 dark:text-slate-300 break-all text-[11px]">
                    {orderDetails.email || 'N/A'}
                  </p>
                </div>
              </div>
            </div>

            {/* 3. SHIPPING ADDRESS DETAILS */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs font-bold text-slate-800 dark:text-slate-100">
                <MapPin className="text-emerald-500" size={18} />
                <span>Shipping Address Details</span>
              </div>
              <div className="space-y-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <p className="font-semibold leading-relaxed">
                  {[
                    orderDetails.shipment_address_line1,
                    orderDetails.shipment_address_line2,
                    orderDetails.shipment_address_line3,
                    orderDetails.shipment_address_line4,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'No address lines'}
                </p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">ZIP Code:</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {orderDetails.zip || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">City:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {orderDetails.city || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">State:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {orderDetails.state || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. PRODUCT DETAILS & SYSTEM IDENTIFIERS */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Package className="text-indigo-500" size={18} />
                <span>Product Details</span>
              </div>
              <div className="space-y-2 text-xs font-medium">
                <div>
                  <span className="text-[11px] text-slate-400 block mb-0.5">Product Name</span>
                  <p className="font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                    {orderDetails.product_name || 'N/A'}
                  </p>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Brand:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {orderDetails.product_brand || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Product Code:</span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {orderDetails.product_code || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Client Code:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {orderDetails.client_product_code || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-1.5">
                  <span className="text-slate-400">Order Qty / Pack Qty:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {orderDetails.order_qty ?? 0} / {orderDetails.pack_qty ?? 0}
                  </span>
                </div>

                {/* System Identifiers Sub-Block */}
                <div className="pt-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700 space-y-1 font-mono text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans font-semibold">Execution ID:</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {orderDetails.execution_id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans font-semibold">Child Order ID:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {orderDetails.child_order_id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans font-semibold">Parent Order ID:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {orderDetails.parent_order_id}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* =================================================================== */}
          {/* SERVICEABLE PINCODES TABLE CARD */}
          {/* =================================================================== */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                  <MapPin size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Serviceable Couriers by Pincode
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                      <span>{displayedServiceableCouriers.length} Services Available</span>
                      {preferredShipmentMode && (
                        <span className="font-extrabold text-amber-600 dark:text-amber-400 uppercase">
                          ({preferredShipmentMode} ONLY)
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Eligible courier partners and routing zones for destination PIN:{' '}
                    <strong className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {currentPincode || orderDetails.zip || '533003'}
                    </strong>
                    {preferredShipmentMode && (
                      <span className="ml-1.5 text-blue-600 dark:text-blue-400 font-semibold">
                        (Filtered by Preferred Shipment Mode: {preferredShipmentMode})
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Inline Pincode Search / Refresh */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-36">
                  <input
                    type="text"
                    value={currentPincode}
                    onChange={(e) => setCurrentPincode(e.target.value)}
                    placeholder="Enter Pincode..."
                    className="w-full pl-3 pr-2 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fetchServiceableCouriers(currentPincode)}
                  disabled={loadingServiceable || !currentPincode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw size={13} className={loadingServiceable ? 'animate-spin' : ''} />
                  <span>Check</span>
                </button>
              </div>
            </div>

            {/* Serviceable Pincodes Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <div className="overflow-x-auto max-h-[340px] scrollbar-thin">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead className="sticky top-0 z-10 bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-xs border-b border-slate-200 dark:border-slate-700 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="py-2 px-3 text-center w-12">S.No</th>
                      <th className="py-2 px-3">COURIER NAME</th>
                      <th className="py-2 px-3">Service Code</th>
                      <th className="py-2 px-3 text-center">SHIP MODE</th>
                      <th className="py-2 px-3">ZONE NAME</th>
                      <th className="py-2 px-3 text-center">PINCODE</th>
                      <th className="py-2 px-3 text-center w-24">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {loadingServiceable ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          <div className="flex items-center justify-center gap-2">
                            <Loader2 size={16} className="animate-spin text-blue-500" />
                            <span className="font-semibold text-xs">
                              Loading serviceable couriers for {currentPincode}...
                            </span>
                          </div>
                        </td>
                      </tr>
                    ) : displayedServiceableCouriers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          <AlertCircle size={24} className="mx-auto text-amber-500 mb-1" />
                          <p className="font-bold text-xs text-slate-700 dark:text-slate-300">
                            No serviceable couriers found{preferredShipmentMode ? ` for ship mode ${preferredShipmentMode}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            No active courier partners configured for pincode{' '}
                            {currentPincode || '533003'}
                            {preferredShipmentMode ? ` matching preferred shipment mode ${preferredShipmentMode}` : ''}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedServiceableCouriers.map((item: any, idx: number) => {
                        const isSelected =
                          selectedCourierCode === (item.serviceCode || item.courierCode);
                        return (
                          <tr
                            key={item.id || idx}
                            onClick={() => {
                              const code = item.serviceCode || item.courierCode;
                              if (code) {
                                setSelectedCourierCode(code);
                                const matched = courierServices.find(
                                  (cs) => cs.serviceCode === code || cs.id === item.serviceId || cs.id === item.id
                                );
                                if (matched) setSelectedCourierServiceId(matched.id);
                              }
                              if (item.shipMode || item.serviceType)
                                setSelectedShipMode(item.shipMode || item.serviceType);
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-amber-500/10 dark:bg-amber-950/30 font-bold'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-1.5 px-3 text-center font-bold text-slate-400 font-mono text-[11px] whitespace-nowrap">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {item.courierName || item.courier_name || 'N/A'}
                            </td>
                            <td className="py-1.5 px-3 font-mono font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                              {item.serviceCode || item.courierCode || 'N/A'}
                            </td>
                            <td className="py-1.5 px-3 text-center whitespace-nowrap">
                              <span className="inline-block px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 leading-tight">
                                {item.shipMode || item.serviceType || 'N/A'}
                              </span>
                            </td>
                            <td className="py-1.5 px-3 whitespace-nowrap">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {item.zoneCode || 'N/A'}
                              </span>
                              {item.zoneName && item.zoneName !== item.zoneCode && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1.5 font-normal">
                                  - {item.zoneName}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {item.pincode || currentPincode || 'N/A'}
                            </td>
                            <td className="py-1.5 px-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const code = item.serviceCode || item.courierCode;
                                  if (code) {
                                    setSelectedCourierCode(code);
                                    const matched = courierServices.find(
                                      (cs) => cs.serviceCode === code || cs.id === item.serviceId || cs.id === item.id
                                    );
                                    if (matched) setSelectedCourierServiceId(matched.id);
                                  }
                                  if (item.shipMode || item.serviceType)
                                    setSelectedShipMode(item.shipMode || item.serviceType);
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold transition-all cursor-pointer leading-tight ${
                                  isSelected
                                    ? 'bg-amber-500 text-white shadow-2xs'
                                    : 'bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                                }`}
                              >
                                {isSelected ? '✓ Selected' : 'Select'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* =================================================================== */}
          {/* MANUAL COURIER ASSIGNMENT FORM */}
          {/* =================================================================== */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs space-y-5">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                    <Truck size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Assign Courier Partner Manually
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Target Execution ID:{' '}
                      <strong className="text-amber-600 dark:text-amber-400 font-mono">
                        {orderDetails.execution_id}
                      </strong>{' '}
                      ({orderDetails.execution_ref_no || 'N/A'})
                    </p>
                  </div>
                </div>

                {loadingStatusDetails && (
                  <span className="text-[11px] font-semibold text-amber-600 flex items-center gap-1.5 self-start md:self-auto">
                    <Loader2 size={13} className="animate-spin" /> Fetching Status API Details...
                  </span>
                )}
              </div>

              {/* Status API Summary Strip: PRODUCT CODE | PRODUCT NAME | PREFERRED MODE | COURIER | SHIP MODE | AWB | AWB Assign Date */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-3 shadow-2xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 text-xs">
                  {/* 1. PRODUCT CODE */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Product Code
                    </span>
                    <p
                      className="font-mono font-bold text-indigo-600 dark:text-indigo-400 truncate"
                      title={orderStatusDetails?.productCode || orderDetails.product_code || ''}
                    >
                      {orderStatusDetails?.productCode || orderDetails.product_code || 'N/A'}
                    </p>
                  </div>

                  {/* 2. PRODUCT NAME */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Product Name
                    </span>
                    <p
                      className="font-semibold text-slate-900 dark:text-slate-100 truncate"
                      title={orderStatusDetails?.productName || orderDetails.product_name || ''}
                    >
                      {orderStatusDetails?.productName || orderDetails.product_name || 'N/A'}
                    </p>
                  </div>

                  {/* 3. PREFERRED SHIPMENT MODE */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Preferred Mode
                    </span>
                    <p className="font-mono font-bold truncate">
                      {loadingProductDetails ? (
                        <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1 text-[11px]">
                          <Loader2 size={12} className="animate-spin" /> Fetching...
                        </span>
                      ) : preferredShipmentMode ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          {preferredShipmentMode}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-normal">N/A</span>
                      )}
                    </p>
                  </div>

                  {/* 4. COURIER */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Courier
                    </span>
                    <p className="font-bold text-amber-600 dark:text-amber-400 truncate">
                      {orderStatusDetails?.courierName ||
                        orderDetails.courier_name ||
                        'Not Assigned'}
                    </p>
                  </div>

                  {/* 5. SHIP MODE */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Ship Mode
                    </span>
                    <p className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                      {orderStatusDetails?.shipMode || orderDetails.ship_mode || 'N/A'}
                    </p>
                  </div>

                  {/* 6. AWB */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      AWB
                    </span>
                    <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 truncate">
                      {orderStatusDetails?.awbNumber || orderDetails.courier_awb_no || 'Pending'}
                    </p>
                  </div>

                  {/* 7. AWB ASSIGN DATE */}
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      AWB Assign Date
                    </span>
                    <p className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {formatDateDisplay(
                        orderStatusDetails?.awbAssignDate ||
                          orderStatusDetails?.courierAssignDate ||
                          (orderDetails as any).awb_assign_date ||
                          (orderDetails as any).courier_assign_date
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleManualCourierSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Courier Code Search with List (Populated from /courier/services?status=all) */}
                <div className="relative" ref={courierDropdownRef}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Courier Code / Partner <span className="text-red-500">*</span>
                    </label>
                    {loadingCouriers ? (
                      <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1">
                        <Loader2 size={12} className="animate-spin" /> Loading Courier Services...
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                        <span>
                          {courierOptions.length} Services ({activeCouriersCount} Active,{' '}
                          {blockedCouriersCount} Blocked)
                        </span>
                        {preferredShipmentMode && (
                          <span className="font-extrabold text-amber-600 dark:text-amber-400 uppercase">
                            ({preferredShipmentMode} ONLY)
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Search Input Box */}
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                      <Search size={14} />
                    </div>

                    <input
                      type="text"
                      value={
                        isCourierDropdownOpen
                          ? courierSearchQuery
                          : selectedOption
                            ? `${selectedOption.code} - ${selectedOption.name}${selectedOption.shipMode ? ` (${selectedOption.shipMode})` : ''}${selectedOption.isBlocked ? ' (Blocked)' : ''}`
                            : selectedCourierCode
                      }
                      onChange={(e) => {
                        setCourierSearchQuery(e.target.value);
                        if (!isCourierDropdownOpen) setIsCourierDropdownOpen(true);
                      }}
                      onFocus={() => {
                        setIsCourierDropdownOpen(true);
                        setCourierSearchQuery('');
                      }}
                      placeholder="-- Select Courier Code / Partner --"
                      className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-16 py-2.5 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none transition-all shadow-2xs"
                    />

                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {(selectedCourierCode || selectedCourierServiceId) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCourierServiceId(null);
                            setSelectedCourierCode('');
                            setSelectedShipMode('');
                            setCourierSearchQuery('');
                          }}
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                          title="Clear selected courier"
                        >
                          <X size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsCourierDropdownOpen((prev) => !prev)}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                      >
                        <ChevronDown
                          size={14}
                          className={`transition-transform duration-200 ${
                            isCourierDropdownOpen ? 'rotate-180 text-amber-500' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Dropdown Options List */}
                  {isCourierDropdownOpen && (
                    <div className="absolute z-50 left-0 right-0 top-full mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl scrollbar-thin">
                      <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <span>All Courier Services</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                            {activeCouriersCount} Active
                          </span>
                          <span className="text-[10px] bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 px-2 py-0.5 rounded-full font-bold">
                            {blockedCouriersCount} Blocked
                          </span>
                        </div>
                      </div>

                      <div className="p-1 divide-y divide-slate-100/60 dark:divide-slate-800/60">
                        {/* Default Select Option */}
                        <div
                          onClick={() => {
                            setSelectedCourierServiceId(null);
                            setSelectedCourierCode('');
                            setSelectedShipMode('');
                            setCourierSearchQuery('');
                            setIsCourierDropdownOpen(false);
                          }}
                          className={`px-3 py-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-semibold ${
                            !selectedCourierCode && !selectedCourierServiceId
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold'
                              : ''
                          }`}
                        >
                          <span>-- Select Courier Code / Partner --</span>
                          {!selectedCourierCode && !selectedCourierServiceId && (
                            <Check size={14} className="text-amber-600 dark:text-amber-400" />
                          )}
                        </div>
                        {filteredCourierOptions.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400">
                            <p className="font-semibold">No courier service found</p>
                            {courierSearchQuery && (
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                matching &ldquo;{courierSearchQuery}&rdquo;
                              </p>
                            )}
                          </div>
                        ) : (
                          filteredCourierOptions.map((opt) => {
                            const isSelected = selectedCourierServiceId
                              ? opt.id === selectedCourierServiceId
                              : selectedCourierCode === opt.code;
                            return (
                              <div
                                key={`${opt.id}-${opt.code}`}
                                onClick={() => handleSelectCourier(opt)}
                                className={`px-3 py-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-2 text-xs ${
                                  isSelected
                                    ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200 font-bold border border-amber-500/20'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                    {opt.code}
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-300 font-semibold text-xs truncate">
                                    {opt.name}
                                  </span>
                                  {opt.shipMode && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                                      {opt.shipMode}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {opt.isBlocked ? (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-900/60 flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                      Blocked
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60 flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                      Active
                                    </span>
                                  )}
                                  {isSelected && (
                                    <Check
                                      size={14}
                                      className="text-amber-600 dark:text-amber-400"
                                    />
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* AWB Number (Optional) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    AWB Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={awbNoInput}
                    onChange={(e) => setAwbNoInput(e.target.value)}
                    placeholder="Enter AWB Tracking Number if available..."
                    className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  disabled={submittingAssign}
                  className="h-11 px-8 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-400 active:scale-95 text-white font-bold text-xs rounded-2xl transition-all shadow-amber-500/20 shadow-2xs flex items-center gap-2 cursor-pointer"
                >
                  {submittingAssign ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Truck size={18} />
                  )}
                  <span>Assign Courier Manually</span>
                </button>
              </div>
            </form>

            {/* OPTION A LOADER ANIMATION MODAL WHEN SUBMITTING */}
            {submittingAssign && (
              <div className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
                  <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <Truck className="h-4 w-4 animate-bounce text-amber-500" />
                    Manual Courier Override Processing
                  </span>
                  <span className="font-mono text-xs font-extrabold text-amber-500">
                    {progressPercent}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-3 p-0.5 border border-slate-300 dark:border-slate-700 shadow-inner overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(progressPercent, 10)}%` }}
                  ></div>
                </div>

                {/* Highway Canvas */}
                <div className="relative w-full h-28 bg-slate-900 rounded-2xl p-3 border border-slate-800 shadow-2xl overflow-hidden flex flex-col justify-between">
                  <div className="absolute top-1/2 left-0 right-0 border-b-2 border-dashed border-amber-400/60 z-0 animate-pulse"></div>

                  <div className="relative z-10 flex items-center justify-between px-2 text-[10px] font-bold text-slate-300">
                    <div className="flex items-center gap-1 bg-slate-950/80 px-2 py-0.5 rounded-md border border-slate-800">
                      <span className="text-amber-400">🏬</span> Execution #
                      {orderDetails.execution_id}
                    </div>
                    <div className="flex items-center gap-1 bg-slate-950/80 px-2 py-0.5 rounded-md border border-slate-800">
                      <span className="text-emerald-400">⚡</span> Manual Courier Partner
                    </div>
                  </div>

                  <div className="relative w-full h-10 flex items-center justify-between px-4">
                    <div
                      className={`absolute transition-all duration-700 ease-out z-20 ${
                        truckState === 'driving'
                          ? 'translate-x-[110px] scale-110'
                          : truckState === 'scanned'
                            ? 'translate-x-[230px] scale-125'
                            : truckState === 'dispatched'
                              ? 'translate-x-[320px] scale-110'
                              : 'left-4 top-1 scale-100'
                      }`}
                    >
                      <div className="relative flex items-center">
                        <div className="text-2xl filter drop-shadow-[0_4px_8px_rgba(245,158,11,0.6)]">
                          🚚
                        </div>
                        {(truckState === 'driving' || truckState === 'scanned') && (
                          <div className="absolute -left-6 flex items-center gap-1 text-[10px]">
                            💨<span className="text-amber-400 animate-ping">⚡</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="relative right-0 flex items-center gap-1">
                      {(truckState === 'scanned' || truckState === 'dispatched') && (
                        <div className="absolute -top-6 -left-5 z-30 animate-bounce text-base">
                          📦 ✅ <Sparkles className="inline h-4 w-4 text-emerald-400" />
                        </div>
                      )}
                      <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sm shadow-lg">
                        🏭
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 text-[11px] font-semibold text-center text-amber-200 truncate">
                    {statusMessageText}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
