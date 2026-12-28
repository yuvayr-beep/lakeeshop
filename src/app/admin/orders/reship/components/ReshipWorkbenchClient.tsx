'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  RotateCcw,
  Search,
  Package,
  AlertTriangle,
  Building2,
  Truck,
  FileText,
  MapPin,
  CheckCircle2,
  XCircle,
  RefreshCw,
  User,
  Calendar,
  X,
  Copy,
  Check,
  Hash,
  Phone,
  Mail,
  Info,
  Send,
  AlertCircle,
  Sparkles,
  CheckCircle,
  PackageX,
} from 'lucide-react';
import {
  orderExceptionsService,
  ReshipSearchParamType,
  ReshipSearchMatchItem,
  ReshipEligibilityData,
  ServiceableCourierItem,
  ReshipReasonItem,
  DEFAULT_RESHIP_REASONS,
  FulfillmentSourceItem,
  DEFAULT_FULFILLMENT_SOURCES,
  ReshipRequestDto,
  ReshipSubmitResponse,
} from '@/services/orderExceptions.service';
import { OrderSelectionModal } from './OrderSelectionModal';
import { ProductSearchSelect } from './ProductSearchSelect';
import { CourierSearchSelect } from './CourierSearchSelect';
import { ReshipSuccessModal } from './ReshipSuccessModal';
import { ReshipWorkflowCard, ActiveReshipData } from './ReshipWorkflowCard';
import { MarkExpectedReturnModal } from './MarkExpectedReturnModal';
import { MarkCourierLostModal } from './MarkCourierLostModal';
import { toast } from 'sonner';

const SEARCH_PARAM_OPTIONS: Array<{ value: ReshipSearchParamType; label: string; placeholder: string }> = [
  { value: 'ORDER_REF_NO', label: 'Order Ref No (e.g. ZK22614881)', placeholder: 'Enter order reference (e.g. ZK22614881)...' },
  { value: 'PHONE_NUMBER', label: 'Phone Number (Mobile)', placeholder: 'Enter 10-digit customer mobile...' },
  { value: 'SOURCE_ORDER_ID', label: 'Source Order ID (Channel)', placeholder: 'Enter client channel order no (e.g. RBLPRP1CH736_1)...' },
  { value: 'CHILD_ORDER_REF_NO', label: 'Child Order Ref No', placeholder: 'Enter child order ref (e.g. ZK22614881-137983)...' },
  { value: 'EXECUTION_REF_NO', label: 'Execution Ref No', placeholder: 'Enter execution ref (e.g. ZK22614881-137983-P1)...' },
  { value: 'PACK_REF_NO', label: 'Pack Ref No', placeholder: 'Enter pack reference barcode (e.g. 2611041108)...' },
  { value: 'AWB_NO', label: 'AWB Waybill Tracking No', placeholder: 'Enter courier waybill tracking number...' },
];

// Helper to translate status code to readable label
const getStatusName = (status?: number | null, name?: string | null): string => {
  if (name && name.trim()) return name.trim().toUpperCase();
  if (status === undefined || status === null) return 'N/A';
  switch (Number(status)) {
    case 1: return 'ORDER_CREATED';
    case 2: return 'ACCEPTED';
    case 3: return 'STOCK_ASSIGNED';
    case 4: return 'COURIER_ASSIGNED';
    case 5: return 'AWB_ASSIGNED';
    case 6: return 'INVOICE_PRINTED';
    case 7: return 'OUTSCAN_DONE';
    case 8: return 'PICKUP_CONFIRMED';
    case 9: return 'IN_TRANSIT';
    case 10: return 'OUT_FOR_DELIVERY';
    case 11: return 'DELIVERED';
    case 12: return 'EXPECTING_RETURN';
    case 13: return 'RETURNED (RTO)';
    case 14: return 'LOST';
    case 15: return 'CANCELLED';
    case 20: return 'REVERSE_PICKUP_RECEIVED';
    default: return `STATUS #${status}`;
  }
};

// Reusable Read-only Form Field Component
function ReadOnlyField({
  label,
  value,
  mono = false,
  copyable = false,
  badge = false,
  badgeColor,
  icon,
}: {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  copyable?: boolean;
  badge?: boolean;
  badgeColor?: string;
  icon?: React.ReactNode;
}) {
  const displayVal = value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '-';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (displayVal !== '-') {
      navigator.clipboard.writeText(displayVal);
      setCopied(true);
      toast.success(`Copied: ${displayVal}`);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {label}
      </label>
      <div className="relative flex items-center">
        {icon && (
          <span className="absolute left-2.5 text-slate-400 dark:text-slate-500 shrink-0 pointer-events-none">
            {icon}
          </span>
        )}
        <div
          className={`w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 rounded-xl text-slate-800 dark:text-slate-200 flex items-center justify-between min-h-[38px] ${
            icon ? 'pl-8' : ''
          } ${copyable ? 'pr-8' : ''}`}
        >
          {badge ? (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                badgeColor || 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
              }`}
            >
              {displayVal}
            </span>
          ) : (
            <span className={`${mono ? 'font-mono' : ''} truncate`} title={displayVal}>
              {displayVal}
            </span>
          )}
        </div>
        {copyable && displayVal !== '-' && (
          <button
            type="button"
            onClick={handleCopy}
            className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors cursor-pointer"
            title="Copy to clipboard"
          >
            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
          </button>
        )}
      </div>
    </div>
  );
}

// Reusable Editable Form Input Component
function EditableInputField({
  label,
  value,
  onChange,
  required = false,
  placeholder = '',
  mono = false,
  icon,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  placeholder?: string;
  mono?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="relative flex items-center">
        {icon && (
          <span className="absolute left-2.5 text-slate-400 dark:text-slate-500 shrink-0 pointer-events-none">
            {icon}
          </span>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors min-h-[38px] ${
            icon ? 'pl-8' : ''
          } ${mono ? 'font-mono' : ''}`}
        />
      </div>
    </div>
  );
}

export function ReshipWorkbenchClient() {
  // Search States
  const [searchParam, setSearchParam] = useState<ReshipSearchParamType>('ORDER_REF_NO');
  const [searchValue, setSearchValue] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);

  // Search Matches & Selection
  const [searchMatches, setSearchMatches] = useState<ReshipSearchMatchItem[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<ReshipSearchMatchItem | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  // Eligibility Inspection State
  const [loadingEligibility, setLoadingEligibility] = useState<boolean>(false);
  const [eligibilityData, setEligibilityData] = useState<ReshipEligibilityData | null>(null);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);

  // Consignee Editable Form State
  const [consigneeForm, setConsigneeForm] = useState({
    customerFirstName: '',
    customerMiddleName: '',
    customerLastName: '',
    mobile: '',
    alternateMobile: '',
    homePhone: '',
    email: '',
    addressLine1: '',
    addressLine2: '',
    addressLine3: '',
    addressLine4: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
  });

  // Reshipment Action Form State
  const [fulfillmentSourceList, setFulfillmentSourceList] = useState<FulfillmentSourceItem[]>(DEFAULT_FULFILLMENT_SOURCES);
  const [fulfillmentSource, setFulfillmentSource] = useState<number>(1);
  const [serviceableCouriers, setServiceableCouriers] = useState<ServiceableCourierItem[]>([]);
  const [loadingServiceableCouriers, setLoadingServiceableCouriers] = useState<boolean>(false);
  const [selectedServiceableCourierId, setSelectedServiceableCourierId] = useState<number | ''>('');
  const [resolvedCourierId, setResolvedCourierId] = useState<number | ''>('');
  const [resolvedCourierServiceId, setResolvedCourierServiceId] = useState<number | ''>('');
  const [loadingCourierDetails, setLoadingCourierDetails] = useState<boolean>(false);
  const [shipMode, setShipMode] = useState<string>('SURFACE');
  const [awbInput, setAwbInput] = useState<string>('');
  const [reshipReasonList, setReshipReasonList] = useState<ReshipReasonItem[]>(DEFAULT_RESHIP_REASONS);
  const [selectedReason, setSelectedReason] = useState<string>('DELIVERY_FAILED');
  const [executionQty, setExecutionQty] = useState<number>(1);
  const [remarks, setRemarks] = useState<string>('');
  const [submittingReship, setSubmittingReship] = useState<boolean>(false);
  const [submitSuccessResult, setSubmitSuccessResult] = useState<ReshipSubmitResponse['data'] | null>(null);
  const [successModalOpen, setSuccessModalOpen] = useState<boolean>(false);
  const [overrideEligibility, setOverrideEligibility] = useState<boolean>(false);
  const [expectedReturnModalOpen, setExpectedReturnModalOpen] = useState<boolean>(false);
  const [markLostModalOpen, setMarkLostModalOpen] = useState<boolean>(false);

  // Active Reshipment Post-Creation 4-Step Workflow State
  const [activeWorkflow, setActiveReshipWorkflow] = useState<ActiveReshipData | null>(null);
  const [showCreateForm, setShowCreateForm] = useState<boolean>(true);

  // Product Selection States (alternateProductId & conditional incorrectProductId)
  const [alternateProductId, setAlternateProductId] = useState<number | null>(null);
  const [alternateProductName, setAlternateProductName] = useState<string>('');
  const [alternateProductSku, setAlternateProductSku] = useState<string>('');

  const [incorrectProductId, setIncorrectProductId] = useState<number | null>(null);
  const [incorrectProductName, setIncorrectProductName] = useState<string>('');
  const [incorrectProductSku, setIncorrectProductSku] = useState<string>('');

  // Inventory & Fulfillment Flags (isAdjust, isPreorder, isExternalFulfillment, externalFulfillmentType)
  const [isAdjust, setIsAdjust] = useState<boolean>(true);
  const [isPreorder, setIsPreorder] = useState<boolean>(false);
  const [isExternalFulfillment, setIsExternalFulfillment] = useState<boolean>(false);
  const [externalFulfillmentType, setExternalFulfillmentType] = useState<number>(1);

  // Load Initial Master Data (Reasons, Fulfillment Sources)
  useEffect(() => {
    let mounted = true;
    const loadMasters = async () => {
      try {
        const [reasons, sources] = await Promise.all([
          orderExceptionsService.getReshipReasons(),
          orderExceptionsService.getFulfillmentSources(),
        ]);
        if (mounted) {
          if (reasons && reasons.length > 0) {
            setReshipReasonList(reasons);
          }
          if (sources && sources.length > 0) {
            setFulfillmentSourceList(sources);
          }
        }
      } catch (err) {
        console.error('Error loading master data:', err);
      }
    };
    loadMasters();
    return () => {
      mounted = false;
    };
  }, []);

  // Product Details & Preferred Shipment Mode State
  const [preferredShipmentMode, setPreferredShipmentMode] = useState<string | null>(null);
  const [loadingProductMode, setLoadingProductMode] = useState<boolean>(false);

  // Fetch Product Details by SKU to determine preferredShipmentMode (e.g. SURFACE or DP)
  const fetchProductShipmentMode = useCallback(async (code?: string | null) => {
    if (!code || !code.trim()) return;
    setLoadingProductMode(true);
    try {
      const prodData = await orderExceptionsService.getProductBySku(code.trim());
      if (prodData) {
        const prefMode = prodData.preferredShipmentMode;
        if (prefMode && typeof prefMode === 'string') {
          const normalized = prefMode.trim().toUpperCase();
          setPreferredShipmentMode(normalized);
          setShipMode(normalized);
          setActiveReshipWorkflow((prev) =>
            prev
              ? {
                  ...prev,
                  shipMode: normalized,
                  preferredShipmentMode: normalized,
                }
              : null
          );
        } else {
          setPreferredShipmentMode(null);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch product details for code:', code, err);
    } finally {
      setLoadingProductMode(false);
    }
  }, []);

  // Handle selecting a serviceable courier from the search dropdown
  const handleSelectServiceableCourier = useCallback(async (courier: ServiceableCourierItem | null) => {
    if (!courier || !courier.id) {
      setSelectedServiceableCourierId('');
      setResolvedCourierId('');
      setResolvedCourierServiceId('');
      return;
    }

    setSelectedServiceableCourierId(courier.id);
    setResolvedCourierServiceId(courier.id);
    setLoadingCourierDetails(true);
    try {
      const serviceDetails = await orderExceptionsService.getCourierServiceById(Number(courier.id));
      if (serviceDetails) {
        if (serviceDetails.courierId) {
          setResolvedCourierId(Number(serviceDetails.courierId));
        }
        if (serviceDetails.id) {
          setResolvedCourierServiceId(Number(serviceDetails.id));
        }
        if (serviceDetails.serviceType) {
          setShipMode(serviceDetails.serviceType);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch courier service details for id:', courier.id, err);
    } finally {
      setLoadingCourierDetails(false);
    }
  }, []);

  // Active Pincode & ShipMode for Serviceable Couriers query
  const activePincode = (consigneeForm.pincode || eligibilityData?.pincode || '').trim();
  const activeShipMode = (preferredShipmentMode || shipMode || 'SURFACE').trim().toUpperCase();

  // Load Serviceable Couriers by Pincode & Ship Mode
  useEffect(() => {
    if (!activePincode || activePincode.length < 6) {
      setServiceableCouriers([]);
      setSelectedServiceableCourierId('');
      setResolvedCourierId('');
      setResolvedCourierServiceId('');
      return;
    }

    let isCurrent = true;
    const fetchCouriers = async () => {
      setLoadingServiceableCouriers(true);
      try {
        const list = await orderExceptionsService.getServiceableCouriers({
          pincode: activePincode,
          shipMode: activeShipMode,
        });
        if (isCurrent) {
          setServiceableCouriers(list);
          if (list && list.length > 0) {
            const currentItem = list.find((c: any) => c.id === selectedServiceableCourierId);
            if (currentItem) {
              handleSelectServiceableCourier(currentItem);
            } else if (!selectedServiceableCourierId) {
              handleSelectServiceableCourier(list[0]);
            }
          } else {
            setSelectedServiceableCourierId('');
            setResolvedCourierId('');
            setResolvedCourierServiceId('');
          }
        }
      } catch (err) {
        console.error('Error fetching serviceable couriers:', err);
      } finally {
        if (isCurrent) setLoadingServiceableCouriers(false);
      }
    };

    fetchCouriers();
    return () => {
      isCurrent = false;
    };
  }, [activePincode, activeShipMode, handleSelectServiceableCourier]);

  // Populate Consignee Form when eligibilityData loads
  const populateConsigneeFromData = useCallback((data: ReshipEligibilityData) => {
    setConsigneeForm({
      customerFirstName: data.customerFirstName || '',
      customerMiddleName: data.customerMiddleName || '',
      customerLastName: data.customerLastName || '',
      mobile: data.mobile || '',
      alternateMobile: data.alternateMobile || '',
      homePhone: data.homePhone || '',
      email: data.email || '',
      addressLine1: data.addressLine1 || '',
      addressLine2: data.addressLine2 || '',
      addressLine3: data.addressLine3 || '',
      addressLine4: data.addressLine4 || '',
      landmark: data.landmark || '',
      city: data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
    });

    if (data.originalQuantity) {
      setExecutionQty(data.originalQuantity);
    }

    // By default, do not pre-select Alternate or Incorrect Product
    setAlternateProductId(null);
    setAlternateProductName('');
    setAlternateProductSku('');
    setIncorrectProductId(null);
    setIncorrectProductName('');
    setIncorrectProductSku('');

    // Reset default flags
    setIsAdjust(true);
    setIsPreorder(false);
    setIsExternalFulfillment(false);
    setExternalFulfillmentType(1);
  }, []);

  // Load Eligibility for selected Child Order
  const fetchEligibility = useCallback(
    async (childOrderId: number) => {
      setLoadingEligibility(true);
      setEligibilityError(null);
      setEligibilityData(null);
      setOverrideEligibility(false);
      setSubmitSuccessResult(null);
      setSuccessModalOpen(false);

      try {
        const res = await orderExceptionsService.getReshipEligibility(childOrderId);
        if ((res.success || res.status) && res.data) {
          setEligibilityData(res.data);
          populateConsigneeFromData(res.data);
          if (res.data.productCode) {
            fetchProductShipmentMode(res.data.productCode);
          }

          const isAllowed = res.data.allowed ?? res.data.isAllowed ?? false;
          if (isAllowed) {
            toast.success('Order is eligible for reshipment');
          } else {
            toast.warning(res.data.reason || 'Order is not eligible for reshipment');
          }
        } else {
          const msg = res.message || 'Could not retrieve reship eligibility details';
          setEligibilityError(msg);
          toast.error(msg);
        }
      } catch (err: any) {
        console.error('Eligibility fetch error:', err);
        const msg = err.response?.data?.message || err.message || 'Failed to fetch reshipment eligibility';
        setEligibilityError(msg);
        toast.error(msg);
      } finally {
        setLoadingEligibility(false);
      }
    },
    [populateConsigneeFromData, fetchProductShipmentMode]
  );

  // Submit Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuery = searchValue.trim();
    if (!cleanQuery) {
      toast.error('Please enter a search value');
      return;
    }

    setSearching(true);
    setSearchMatches([]);
    setSelectedMatch(null);
    setEligibilityData(null);
    setEligibilityError(null);
    setSubmitSuccessResult(null);
    setSuccessModalOpen(false);
    setActiveReshipWorkflow(null);
    setPreferredShipmentMode(null);
    setServiceableCouriers([]);
    setSelectedServiceableCourierId('');
    setResolvedCourierId('');
    setResolvedCourierServiceId('');

    try {
      const res = await orderExceptionsService.searchReshipOrders(searchParam, cleanQuery);
      if ((res.success || res.status) && res.data) {
        const matches = res.data.matches || [];
        if (matches.length > 0) {
          setSearchMatches(matches);
          setSelectedMatch(matches[0]);
          fetchEligibility(matches[0].childOrderId);

          if (matches[0].productCode) {
            fetchProductShipmentMode(matches[0].productCode);
          }

          if (matches.length > 1) {
            toast.info(`Found ${matches.length} matching orders. Displaying first match.`);
          } else {
            toast.success(`Found order ${matches[0].orderRefNo}`);
          }

          // If the match is an active reshipment (e.g. ZK23640098-01-P1-R1)
          if (
            matches[0].executionRefNo?.includes('-R') ||
            matches[0].executionRefNo?.includes('-RS') ||
            cleanQuery.includes('-R')
          ) {
            const productSku = matches[0].productCode || matches[0].clientProductCode;
            const workflowData: ActiveReshipData = {
              executionId: matches[0].executionId,
              executionRefNo: matches[0].executionRefNo || `EXEC-${matches[0].executionId}`,
              executionStatus: Number(matches[0].executionStatus ?? matches[0].statusId ?? (matches[0].awbNumber ? 5 : 4)),
              childOrderId: matches[0].childOrderId,
              packRefNo: matches[0].packRefNo,
              courierId: matches[0].courierId || undefined,
              courierName: matches[0].courierName || undefined,
              shipMode: matches[0].preferredShipmentMode || preferredShipmentMode || matches[0].shipMode || 'SURFACE',
              preferredShipmentMode: matches[0].preferredShipmentMode || preferredShipmentMode || null,
              productCode: productSku,
              productName: matches[0].productName || matches[0].clientProductName,
              awbNumber: matches[0].awbNumber || null,
              pincode: matches[0].pincode || undefined,
              city: matches[0].city || undefined,
              state: matches[0].state || undefined,
              customerName: matches[0].customerName || undefined,
              mobile: matches[0].mobile || undefined,
              invoicePrinted: Number(matches[0].executionStatus ?? matches[0].statusId ?? 0) >= 6,
            };
            setActiveReshipWorkflow(workflowData);
            setShowCreateForm(false);
          }
        } else if (res.data.childOrderId) {
          fetchEligibility(res.data.childOrderId);
          if (res.data.productCode) {
            fetchProductShipmentMode(res.data.productCode);
          }
        } else {
          toast.error('No matching order found for reshipment');
        }
      } else {
        toast.error(res.message || 'No orders found matching search criteria');
      }
    } catch (err: any) {
      console.error('Reship search failed:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to search order for reshipment';
      toast.error(msg);
    } finally {
      setSearching(false);
    }
  };

  // Match Switcher
  const handleSelectMatch = (match: ReshipSearchMatchItem) => {
    setSelectedMatch(match);
    setModalOpen(false);
    setActiveReshipWorkflow(null);
    fetchEligibility(match.childOrderId);
    if (match.productCode) {
      fetchProductShipmentMode(match.productCode);
    }
  };

  const selectedPlaceholder = useMemo(() => {
    const found = SEARCH_PARAM_OPTIONS.find((o) => o.value === searchParam);
    return found ? found.placeholder : 'Enter search value...';
  }, [searchParam]);

  const isEligible = eligibilityData?.allowed ?? eligibilityData?.isAllowed ?? false;

  const resolvedExecutionId =
    eligibilityData?.latestExecutionId ??
    eligibilityData?.sourceExecutionId ??
    selectedMatch?.executionId ??
    null;

  const resolvedExecutionRefNo =
    eligibilityData?.executionRefNo ||
    eligibilityData?.orderMetadata?.executionRefNo ||
    selectedMatch?.executionRefNo ||
    '';

  const latestStatusCode =
    eligibilityData?.latestExecutionStatus ??
    eligibilityData?.orderMetadata?.currentExecutionStatus ??
    selectedMatch?.executionStatus;

  const latestStatusName = (
    eligibilityData?.orderMetadata?.currentExecutionStatusName ||
    selectedMatch?.executionStatusName ||
    getStatusName(latestStatusCode)
  ).toUpperCase();

  const isOutscanDone =
    Number(latestStatusCode) === 7 ||
    latestStatusName === 'OUTSCAN_DONE' ||
    (eligibilityData?.reason || '').toUpperCase().includes('OUTSCAN_DONE');

  const isAlreadyLost =
    Number(latestStatusCode) === 14 ||
    latestStatusName === 'LOST';

  const isPartialProductReason = selectedReason === 'PARTIAL_PRODUCT';
  const canSubmitReship = isEligible || (overrideEligibility && isOutscanDone) || isPartialProductReason;

  // Handle Reshipment Form Submission
  const handleSubmitReshipment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!eligibilityData) {
      toast.error('Please search and verify an order first');
      return;
    }

    if (!canSubmitReship) {
      toast.error('Cannot proceed: Order is not eligible for reshipment according to policy');
      return;
    }

    // MANDATORY FIELDS CHECK (Only the 5 specified mandatory fields):
    // 1. childOrderId
    if (!eligibilityData.childOrderId) {
      toast.error('Child Order ID is mandatory');
      return;
    }

    // 2. sourceExecutionId
    const sourceExecId = eligibilityData.latestExecutionId || selectedMatch?.executionId;
    if (!sourceExecId) {
      toast.error('Source Execution ID is mandatory');
      return;
    }

    // 3. reshipReason
    if (!selectedReason || !selectedReason.trim()) {
      toast.error('Reship Reason is mandatory');
      return;
    }

    // 4. executionQty
    const qty = Number(executionQty);
    if (!qty || qty < 1) {
      toast.error('Execution Quantity is mandatory and must be at least 1');
      return;
    }

    // Validate Incorrect Product when reason is INCORRECT_PRODUCT
    if (selectedReason === 'INCORRECT_PRODUCT' && !incorrectProductId) {
      toast.error('Please select the Incorrect Product Delivered');
      return;
    }

    const cleanAwb = awbInput.trim();

    setSubmittingReship(true);
    try {
      const payload: ReshipRequestDto = {
        // Mandatory fields:
        childOrderId: eligibilityData.childOrderId,
        sourceExecutionId: sourceExecId,
        fulfillmentSource: Number(fulfillmentSource) || 1,
        reshipReason: selectedReason.trim(),
        executionQty: qty,

        // Product IDs (always pass null if not selected):
        alternateProductId: alternateProductId ? Number(alternateProductId) : null,
        incorrectProductId: (selectedReason === 'INCORRECT_PRODUCT' && incorrectProductId)
          ? Number(incorrectProductId)
          : (incorrectProductId ? Number(incorrectProductId) : null),
        isAdjust: selectedReason === 'PARTIAL_PRODUCT' ? isAdjust : true,
        isPreorder: isPreorder,
        isExternalFulfillment: isExternalFulfillment,
        externalFulfillmentType: isExternalFulfillment ? Number(externalFulfillmentType) : 0,

        // Logistics (optional):
        courierId: resolvedCourierId ? Number(resolvedCourierId) : 0,
        courierServiceId: resolvedCourierServiceId
          ? Number(resolvedCourierServiceId)
          : selectedServiceableCourierId
          ? Number(selectedServiceableCourierId)
          : 0,
        awbNumber: cleanAwb || undefined,
        manualAwbNumber: cleanAwb || undefined,
        shipMode: shipMode.trim() || undefined,

        // Consignee & Destination (optional):
        customerFirstName: consigneeForm.customerFirstName.trim() || undefined,
        customerMiddleName: consigneeForm.customerMiddleName.trim() || undefined,
        customerLastName: consigneeForm.customerLastName.trim() || undefined,
        mobile: consigneeForm.mobile.trim() || undefined,
        alternateMobile: consigneeForm.alternateMobile.trim() || undefined,
        homePhone: consigneeForm.homePhone.trim() || undefined,
        email: consigneeForm.email.trim() || undefined,

        addressLine1: consigneeForm.addressLine1.trim() || undefined,
        addressLine2: consigneeForm.addressLine2.trim() || undefined,
        addressLine3: consigneeForm.addressLine3.trim() || undefined,
        addressLine4: consigneeForm.addressLine4.trim() || undefined,
        landmark: consigneeForm.landmark.trim() || undefined,
        city: consigneeForm.city.trim() || undefined,
        state: consigneeForm.state.trim() || undefined,
        pincode: consigneeForm.pincode.trim() || undefined,

        remarks: remarks.trim() || undefined,
      };

      const res = await orderExceptionsService.createReshipment(payload);
      if (res && (res.status || res.success)) {
        toast.success(res.message || 'Reshipment booked successfully!');
        setSubmitSuccessResult(res.data);
        setSuccessModalOpen(true);

        // Populate Active Reshipment Lifecycle Stepper
        const execId = Number(res.data?.id || res.data?.executionId);
        const resolvedCourierItem = serviceableCouriers.find((c) => c.id === resolvedCourierId);
        const productSku = eligibilityData.productCode || selectedMatch?.productCode;
        const newWorkflowData: ActiveReshipData = {
          executionId: execId,
          executionRefNo: res.data?.executionRefNo || `EXEC-${execId}`,
          executionStatus: Number(res.data?.executionStatus) || (res.data?.awbNumber ? 5 : 4),
          childOrderId: Number(res.data?.childOrderId || eligibilityData.childOrderId),
          sourceExecutionId: Number(res.data?.sourceExecutionId || sourceExecId),
          packRefNo: res.data?.packRefNo,
          courierId: res.data?.courierId || (resolvedCourierId ? Number(resolvedCourierId) : undefined),
          courierName: res.data?.courierName || resolvedCourierItem?.courierName || (resolvedCourierId ? `Courier #${resolvedCourierId}` : undefined),
          courierServiceId: resolvedCourierServiceId ? Number(resolvedCourierServiceId) : undefined,
          shipMode: preferredShipmentMode || res.data?.shipMode || shipMode,
          preferredShipmentMode: preferredShipmentMode || null,
          productCode: productSku,
          productName: eligibilityData.productName || selectedMatch?.productName,
          awbNumber: res.data?.awbNumber || null,
          pincode: res.data?.pincode || consigneeForm.pincode,
          city: res.data?.city || consigneeForm.city,
          state: res.data?.state || consigneeForm.state,
          customerName: res.data?.customerName || consigneeForm.customerFirstName,
          mobile: res.data?.mobile || consigneeForm.mobile,
          invoicePrinted: Number(res.data?.executionStatus) >= 6,
        };
        setActiveReshipWorkflow(newWorkflowData);
        setShowCreateForm(false);
      } else {
        toast.error(res?.message || 'Failed to submit reshipment');
      }
    } catch (err: any) {
      console.error('Submit reshipment error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to submit reshipment';
      toast.error(errMsg);
    } finally {
      setSubmittingReship(false);
    }
  };

  return (
    <div className="space-y-5 pb-16">
      {/* Search Criteria Card + Eligibility Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Search Order for Reshipment
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Searches: Order Ref, Phone, Channel ID, Child Ref, Execution Ref, Pack Ref, AWB
          </span>
        </div>

        {/* Search Form */}
        <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          {/* Parameter Dropdown */}
          <div className="sm:col-span-4 space-y-1">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Search Parameter *
            </label>
            <select
              value={searchParam}
              onChange={(e) => setSearchParam(e.target.value as ReshipSearchParamType)}
              className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {SEARCH_PARAM_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div className="sm:col-span-6 space-y-1">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Search Value *
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={selectedPlaceholder}
                className="w-full text-xs font-bold pl-9 pr-8 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => setSearchValue('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Search Button */}
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={searching || !searchValue.trim()}
              className="w-full h-[42px] flex items-center justify-center gap-2 px-4 text-xs font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {searching ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Search size={14} />
                  <span>Search Order</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Multi-Match Bar if more than 1 order matched */}
        {searchMatches.length > 1 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Multiple matches ({searchMatches.length}):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {searchMatches.map((m) => (
                  <button
                    key={m.childOrderId || m.executionId}
                    type="button"
                    onClick={() => handleSelectMatch(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                      selectedMatch?.childOrderId === m.childOrderId
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.orderRefNo}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              View All Matches Table
            </button>
          </div>
        )}

        {/* =================================================================== */}
        {/* ELIGIBILITY BANNER (MOVED NEXT TO / DIRECTLY UNDER SEARCH) */}
        {/* =================================================================== */}
        {loadingEligibility && (
          <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 flex items-center justify-between text-xs text-blue-900 dark:text-blue-200 animate-pulse">
            <div className="flex items-center gap-2.5">
              <RefreshCw size={18} className="animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-semibold">
                Verifying reshipment eligibility & policy rules with backend for {selectedMatch?.orderRefNo || 'selected order'}...
              </span>
            </div>
          </div>
        )}

        {eligibilityError && !loadingEligibility && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2.5 font-medium">
            <XCircle size={18} className="text-rose-600 shrink-0" />
            <span>{eligibilityError}</span>
          </div>
        )}

        {eligibilityData && !loadingEligibility && (
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
              isEligible
                ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
                : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-3">
              {isEligible ? (
                <CheckCircle2 size={22} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle size={22} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black tracking-tight">
                    {isEligible ? 'ELIGIBLE FOR RESHIPMENT' : 'NOT ELIGIBLE FOR RESHIPMENT'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
                      isEligible
                        ? 'bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100'
                        : 'bg-rose-200 text-rose-900 dark:bg-rose-900 dark:text-rose-100'
                    }`}
                  >
                    allowed: {String(isEligible)}
                  </span>
                </div>
                <p className="text-xs font-semibold mt-0.5 opacity-90">
                  {eligibilityData.reason ||
                    (isEligible
                      ? 'Order satisfies all validation criteria for replacement booking.'
                      : 'Order does not meet criteria for reshipment.')}
                </p>
                {!isEligible && (
                  <p className="text-[11px] font-medium mt-1 opacity-80">
                    {isOutscanDone
                      ? 'Status is OUTSCAN_DONE: you can mark this execution as Expected Return (or Lost) to re-check reship eligibility.'
                      : `Current status (${latestStatusName}) is not OUTSCAN_DONE — changing status to Expected Return or Reship is not allowed.`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
              <span className="text-xs font-semibold">Prior Reships:</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                {eligibilityData.reshipCount ?? 0}
              </span>
              {eligibilityData.isAdminEscalationRequired && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border border-amber-300">
                  Admin Escalation Required
                </span>
              )}
              {Boolean((eligibilityData.reshipCount ?? 0) > 0 && eligibilityData.latestExecutionId) && (
                <button
                  type="button"
                  onClick={() => {
                    const prodSku = eligibilityData.productCode || eligibilityData.clientSkuCode || selectedMatch?.productCode;
                    setActiveReshipWorkflow({
                      executionId: eligibilityData.latestExecutionId!,
                      executionRefNo: eligibilityData.executionRefNo || `EXEC-${eligibilityData.latestExecutionId}`,
                      executionStatus: eligibilityData.latestExecutionStatus || (eligibilityData.latestAwb ? 5 : 4),
                      childOrderId: eligibilityData.childOrderId,
                      sourceExecutionId: eligibilityData.latestExecutionId,
                      packRefNo: eligibilityData.packRefNo,
                      courierId: eligibilityData.latestCourierId || undefined,
                      shipMode: preferredShipmentMode || eligibilityData.preferredShipmentMode || eligibilityData.shipMode || 'SURFACE',
                      preferredShipmentMode: preferredShipmentMode || eligibilityData.preferredShipmentMode || null,
                      productCode: prodSku,
                      productName: eligibilityData.productName || eligibilityData.clientProductName || selectedMatch?.productName,
                      awbNumber: eligibilityData.latestAwb || null,
                      pincode: eligibilityData.pincode || undefined,
                      city: eligibilityData.city || undefined,
                      state: eligibilityData.state || undefined,
                      customerName: eligibilityData.customerFirstName || undefined,
                      mobile: eligibilityData.mobile || undefined,
                      invoicePrinted: (eligibilityData.latestExecutionStatus ?? 0) >= 6,
                    });
                    setShowCreateForm(false);
                    setTimeout(() => {
                      document.getElementById('reship-workflow-section')?.scrollIntoView({ behavior: 'smooth' });
                    }, 50);
                  }}
                  className="px-3 py-1 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                >
                  <Truck size={12} />
                  <span>View Active Reshipment Workflow</span>
                </button>
              )}
              {!isEligible && (
                <div className="flex flex-wrap items-center gap-2 ml-1">
                  <button
                    type="button"
                    disabled={!isOutscanDone || !resolvedExecutionId}
                    onClick={() => setExpectedReturnModalOpen(true)}
                    title={
                      !isOutscanDone
                        ? `Not allowed: status is ${latestStatusName} (must be OUTSCAN_DONE)`
                        : !resolvedExecutionId
                        ? 'Execution ID not available'
                        : 'Mark execution as Expected Return (Status #12)'
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all ${
                      isOutscanDone && resolvedExecutionId
                        ? 'bg-amber-600 hover:bg-amber-700 active:scale-95 text-white cursor-pointer'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-70'
                    }`}
                  >
                    <RotateCcw size={13} />
                    <span>Mark As Expected Return</span>
                  </button>

                  <button
                    type="button"
                    disabled={!resolvedExecutionRefNo || isAlreadyLost}
                    onClick={() => setMarkLostModalOpen(true)}
                    title={
                      !resolvedExecutionRefNo
                        ? 'Execution Ref No not available'
                        : isAlreadyLost
                        ? 'Execution is already marked as LOST'
                        : 'Mark execution as Lost by Courier'
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all ${
                      resolvedExecutionRefNo && !isAlreadyLost
                        ? 'bg-rose-600 hover:bg-rose-700 active:scale-95 text-white cursor-pointer'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-70'
                    }`}
                  >
                    <PackageX size={13} />
                    <span>Mark as Lost</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ACTIVE RESHIPMENT POST-CREATION 4-STEP WORKFLOW CARD */}
      {/* =================================================================== */}
      {activeWorkflow && (
        <div id="reship-workflow-section" className="space-y-3">
          <ReshipWorkflowCard
            data={activeWorkflow}
            onUpdateData={(updater) => setActiveReshipWorkflow((prev) => (prev ? updater(prev) : null))}
            onNewReshipment={() => {
              setActiveReshipWorkflow(null);
              setShowCreateForm(true);
              setSubmitSuccessResult(null);
              setSelectedMatch(null);
              setEligibilityData(null);
              setSearchValue('');
            }}
            clientId={eligibilityData?.orderMetadata?.clientId || eligibilityData?.clientId}
            productId={eligibilityData?.productId}
            preferredShipmentMode={preferredShipmentMode || activeWorkflow.preferredShipmentMode}
            productCode={selectedMatch?.productCode || eligibilityData?.productCode || activeWorkflow.productCode}
          />

          {!showCreateForm && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Original order details and booking form are hidden while managing the active reshipment.</span>
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Show Booking Form &darr;
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Empty State before search */}
      {!selectedMatch && !searching && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto border border-blue-100 dark:border-blue-900">
            <Search size={26} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">
            No Order Searched Yet
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Enter an Order Ref No (e.g. <code className="font-mono text-slate-600 dark:text-slate-300">ZK22614881</code>), Customer Phone, AWB, or Child Ref to view order details and verify reshipment eligibility.
          </p>
        </div>
      )}

      {/* 4. Display Combined Details Card */}
      {selectedMatch && eligibilityData && (showCreateForm || !activeWorkflow) && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* =================================================================== */}
          {/* COMBINED SECTION UNDER SINGLE HEADING */}
          {/* =================================================================== */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Order Details & Reshipment Verification
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fetchEligibility(selectedMatch.childOrderId)}
                  disabled={loadingEligibility}
                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Re-check eligibility"
                >
                  <RefreshCw size={11} className={loadingEligibility ? 'animate-spin' : ''} />
                  <span>Refresh Eligibility</span>
                </button>
              </div>
            </div>

            {/* ROW 1: 3 CARDS IN A SINGLE ROW */}
            {/* 1. Order Identifiers | 2. Latest Execution & Logistics | 3. Product & Commercial Pricing */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* CARD 1: Order Identifiers */}
              <div className="bg-slate-50/60 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-extrabold text-blue-700 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Hash size={13} /> Order Identifiers
                </h3>
                <div className="space-y-2.5">
                  <ReadOnlyField label="Order Ref No" value={selectedMatch.orderRefNo} mono copyable />
                  <ReadOnlyField label="Source Order ID (Channel)" value={selectedMatch.sourceOrderId} mono copyable />
                  <ReadOnlyField label="Child Order Ref No" value={selectedMatch.childOrderRefNo} mono copyable />
                  <ReadOnlyField label="Execution ID" value={selectedMatch.executionId} mono />
                  <ReadOnlyField label="Execution Ref No" value={selectedMatch.executionRefNo} mono copyable />
                  <ReadOnlyField label="Pack Ref No" value={selectedMatch.packRefNo} mono copyable />
                  <ReadOnlyField label="Order Date" value={selectedMatch.orderDate} icon={<Calendar size={13} />} />
                </div>
              </div>

              {/* CARD 2: Latest Execution & Logistics */}
              <div className="bg-slate-50/60 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Truck size={13} /> Latest Execution & Logistics
                </h3>
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <ReadOnlyField label="Latest Execution ID" value={eligibilityData.latestExecutionId} mono copyable />
                    <ReadOnlyField
                      label="Latest Status"
                      value={`${getStatusName(eligibilityData.latestExecutionStatus)} (#${eligibilityData.latestExecutionStatus ?? '-'})`}
                      badge
                      badgeColor="bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300"
                    />
                  </div>
                  <ReadOnlyField label="Latest AWB" value={eligibilityData.latestAwb} mono copyable />
                  <div className="grid grid-cols-2 gap-2">
                    <ReadOnlyField label="Latest Courier ID" value={eligibilityData.latestCourierId} mono />
                    <ReadOnlyField label="Parent Order ID" value={eligibilityData.parentOrderId} mono />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <ReadOnlyField label="Original Courier ID" value={eligibilityData.originalCourierId} mono />
                    <ReadOnlyField label="Original Courier Name" value={eligibilityData.originalCourierName || '-'} />
                  </div>
                  <ReadOnlyField label="Original AWB Number" value={eligibilityData.originalAwbNumber} mono copyable />
                  <ReadOnlyField label="Original Invoice Number" value={eligibilityData.originalInvoiceNumber} mono />
                </div>
              </div>

              {/* CARD 3: Product & Commercial Pricing */}
              <div className="bg-slate-50/60 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-extrabold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <Package size={13} /> Product & Commercial Pricing
                </h3>
                <div className="space-y-2.5">
                  <ReadOnlyField label="Product Name" value={eligibilityData.productName} />
                  <ReadOnlyField label="Product Code (SKU)" value={eligibilityData.productCode} mono copyable />
                  <ReadOnlyField label="Client Product Name" value={eligibilityData.clientProductName} />
                  <ReadOnlyField label="Client SKU Code" value={eligibilityData.clientSkuCode} mono copyable />
                  <div className="grid grid-cols-2 gap-2">
                    <ReadOnlyField
                      label="Client Unit Price"
                      value={
                        eligibilityData.clientUnitPrice !== undefined && eligibilityData.clientUnitPrice !== null
                          ? `₹${Number(eligibilityData.clientUnitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : '-'
                      }
                      mono
                    />
                    <ReadOnlyField label="Original Quantity" value={eligibilityData.originalQuantity} mono />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <ReadOnlyField label="Available Stock" value={eligibilityData.availableStock ?? 'N/A'} mono />
                    <ReadOnlyField
                      label="Preferred Shipment Mode"
                      value={loadingProductMode ? 'Loading...' : (preferredShipmentMode || '-')}
                      badge={!!preferredShipmentMode}
                      badgeColor="bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ROW 2: CONSIGNEE & SHIPPING DESTINATION (SEPARATE ROW, ALL FIELDS SEPARATE AND EDITABLE) */}
            <div className="bg-slate-50/60 dark:bg-slate-800/40 p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2.5">
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-rose-600 dark:text-rose-400" />
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                      Consignee & Shipping Destination (Editable for Reshipment)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      All address fields are kept separate for POST API submission. Update customer details or delivery address if needed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => populateConsigneeFromData(eligibilityData)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Reset to Original Address
                </button>
              </div>

              {/* Customer Name Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <EditableInputField
                  label="First Name"
                  value={consigneeForm.customerFirstName}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, customerFirstName: val }))}
                  placeholder="e.g. Rahul"
                  icon={<User size={13} />}
                />
                <EditableInputField
                  label="Middle Name"
                  value={consigneeForm.customerMiddleName}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, customerMiddleName: val }))}
                  placeholder="e.g. Kumar"
                />
                <EditableInputField
                  label="Last Name"
                  value={consigneeForm.customerLastName}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, customerLastName: val }))}
                  placeholder="e.g. Sharma"
                />
              </div>

              {/* Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <EditableInputField
                  label="Primary Mobile"
                  value={consigneeForm.mobile}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, mobile: val }))}
                  placeholder="10-digit mobile..."
                  mono
                  icon={<Phone size={13} />}
                />
                <EditableInputField
                  label="Alternate Mobile"
                  value={consigneeForm.alternateMobile}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, alternateMobile: val }))}
                  placeholder="Alternate mobile..."
                  mono
                  icon={<Phone size={13} />}
                />
                <EditableInputField
                  label="Home Phone"
                  value={consigneeForm.homePhone}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, homePhone: val }))}
                  placeholder="Landline / home phone..."
                  mono
                />
                <EditableInputField
                  label="Customer Email"
                  value={consigneeForm.email}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, email: val }))}
                  placeholder="customer@domain.com"
                  icon={<Mail size={13} />}
                />
              </div>

              {/* Address Lines 1 - 4 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <EditableInputField
                  label="Address Line 1 (Flat / House / Building)"
                  value={consigneeForm.addressLine1}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, addressLine1: val }))}
                  placeholder="e.g. Flat 402, Sunshine Apartments"
                  icon={<Building2 size={13} />}
                />
                <EditableInputField
                  label="Address Line 2 (Street / Road / Colony)"
                  value={consigneeForm.addressLine2}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, addressLine2: val }))}
                  placeholder="e.g. 12th Main Road, 4th Cross"
                />
                <EditableInputField
                  label="Address Line 3 (Area / Locality)"
                  value={consigneeForm.addressLine3}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, addressLine3: val }))}
                  placeholder="e.g. Indiranagar Sector 2"
                />
                <EditableInputField
                  label="Address Line 4 (Additional Details / Delivery Notes)"
                  value={consigneeForm.addressLine4}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, addressLine4: val }))}
                  placeholder="e.g. Opposite Water Tank"
                />
              </div>

              {/* Landmark, City, State, Pincode */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <EditableInputField
                  label="Landmark"
                  value={consigneeForm.landmark}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, landmark: val }))}
                  placeholder="e.g. Near Metro Pillar 125"
                />
                <EditableInputField
                  label="City"
                  value={consigneeForm.city}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, city: val }))}
                  placeholder="e.g. Bengaluru"
                />
                <EditableInputField
                  label="State"
                  value={consigneeForm.state}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, state: val }))}
                  placeholder="e.g. Karnataka"
                />
                <EditableInputField
                  label="Pincode"
                  value={consigneeForm.pincode}
                  onChange={(val) => setConsigneeForm((prev) => ({ ...prev, pincode: val }))}
                  placeholder="6-digit pincode"
                  mono
                />
              </div>
            </div>
          </div>

          {/* =================================================================== */}
          {/* RESHIPMENT ACTION & SUBMISSION FORM */}
          {/* =================================================================== */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Reshipment Booking & Dispatch
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">
                POST /order/reship
              </span>
            </div>

            {/* Non-eligible Notice */}
            {!isEligible && (
              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  isOutscanDone
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60'
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-xs font-bold ${
                    isOutscanDone
                      ? 'text-amber-900 dark:text-amber-200'
                      : 'text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <AlertCircle
                    size={16}
                    className={`${isOutscanDone ? 'text-amber-600' : 'text-rose-600'} shrink-0`}
                  />
                  <span>
                    Order is marked NOT ELIGIBLE by business rules (
                    {eligibilityData.reason || 'Status restriction'})
                  </span>
                </div>
                {isOutscanDone ? (
                  <>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Execution status is <strong>OUTSCAN_DONE</strong>. Use{' '}
                      <strong>Mark As Expected Return</strong> (or <strong>Mark as Lost</strong>) in
                      the eligibility card above to update status and re-check reship eligibility.
                    </p>
                    <label className="inline-flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overrideEligibility}
                        onChange={(e) => setOverrideEligibility(e.target.checked)}
                        className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                        Authorize Override (Supervisor Access)
                      </span>
                    </label>
                  </>
                ) : (
                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                    Current status is <strong>{latestStatusName}</strong> (not{' '}
                    <strong>OUTSCAN_DONE</strong>). Changing status to Expected Return or creating a
                    Reshipment is not allowed for this status unless{' '}
                    <strong>Partial/Missing Product (PARTIAL_PRODUCT)</strong> is selected.
                  </p>
                )}
                {isPartialProductReason && (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    Partial/Missing Product (PARTIAL_PRODUCT) selected — Submit Reshipment Order is enabled.
                  </p>
                )}
              </div>
            )}

            {/* Success Card if reshipment was submitted */}
            {submitSuccessResult && (
              <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-400 dark:border-emerald-800 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-100">
                    <CheckCircle size={22} className="text-emerald-600 shrink-0" />
                    <h3 className="text-sm font-extrabold">Reshipment Created Successfully!</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuccessModalOpen(true)}
                    className="px-3 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer"
                  >
                    View Details Popup
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <ReadOnlyField label="New Execution Ref No" value={submitSuccessResult.executionRefNo} mono copyable />
                  <ReadOnlyField label="Execution ID" value={submitSuccessResult.executionId} mono />
                  <ReadOnlyField label="Pack Ref No" value={submitSuccessResult.packRefNo} mono copyable />
                  <ReadOnlyField label="Status" value={submitSuccessResult.statusName} badge badgeColor="bg-emerald-100 text-emerald-800" />
                </div>
              </div>
            )}

            {/* Action Form Inputs */}
            <form onSubmit={handleSubmitReshipment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* 1. Reship Reason - Mandatory */}
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Reship Reason <span className="text-rose-500 font-extrabold">* (Mandatory)</span>
                  </label>
                  <select
                    value={selectedReason}
                    onChange={(e) => {
                      const newReason = e.target.value;
                      setSelectedReason(newReason);
                      if (newReason === 'PARTIAL_PRODUCT') {
                        setIsAdjust(true);
                      }
                      if (newReason !== 'INCORRECT_PRODUCT') {
                        setIncorrectProductId(null);
                        setIncorrectProductName('');
                        setIncorrectProductSku('');
                      }
                    }}
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {reshipReasonList.map((reason) => (
                      <option key={reason.code} value={reason.code}>
                        {reason.displayName} ({reason.code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Fulfillment Source - Mandatory */}
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Fulfillment Source <span className="text-rose-500 font-extrabold">* (Mandatory)</span>
                  </label>
                  <select
                    value={fulfillmentSource}
                    onChange={(e) => setFulfillmentSource(Number(e.target.value))}
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {fulfillmentSourceList.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.displayName || source.code}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Execution Qty - Mandatory */}
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Execution Quantity <span className="text-rose-500 font-extrabold">* (Mandatory)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={executionQty}
                    onChange={(e) => setExecutionQty(Number(e.target.value) || 1)}
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 4. Product Selection: Alternate / Reship Product (Optional) */}
                <div className={selectedReason === 'INCORRECT_PRODUCT' ? 'sm:col-span-6' : 'sm:col-span-12'}>
                  <ProductSearchSelect
                    label="Alternate / Replacement Product (Optional)"
                    placeholder="Search replacement product by name or SKU (Optional)..."
                    selectedProductId={alternateProductId}
                    selectedProductName={alternateProductName}
                    selectedProductSku={alternateProductSku}
                    onSelect={(p) => {
                      setAlternateProductId(p.id);
                      setAlternateProductName(p.name);
                      setAlternateProductSku(p.sku);
                      if (p.sku) {
                        fetchProductShipmentMode(p.sku);
                      }
                    }}
                    onClear={() => {
                      setAlternateProductId(null);
                      setAlternateProductName('');
                      setAlternateProductSku('');
                      const origCode = selectedMatch?.productCode || eligibilityData?.productCode;
                      if (origCode) {
                        fetchProductShipmentMode(origCode);
                      }
                    }}
                    badgeText={alternateProductSku ? `SKU: ${alternateProductSku}` : undefined}
                    helpText="Optional: Leave blank to reship original product, or select a replacement product."
                  />
                </div>

                {/* 5. Incorrect Product Selection (Conditional: only when INCORRECT_PRODUCT is selected) */}
                {selectedReason === 'INCORRECT_PRODUCT' && (
                  <div className="sm:col-span-6">
                    <ProductSearchSelect
                      label="Incorrect Product Delivered"
                      required
                      placeholder="Search incorrect product by name or SKU..."
                      selectedProductId={incorrectProductId}
                      selectedProductName={incorrectProductName}
                      selectedProductSku={incorrectProductSku}
                      onSelect={(p) => {
                        setIncorrectProductId(p.id);
                        setIncorrectProductName(p.name);
                        setIncorrectProductSku(p.sku);
                      }}
                      onClear={() => {
                        setIncorrectProductId(null);
                        setIncorrectProductName('');
                        setIncorrectProductSku('');
                      }}
                      badgeText={incorrectProductSku ? `SKU: ${incorrectProductSku}` : undefined}
                      helpText="The incorrect product that was mistakenly shipped to the customer."
                    />
                  </div>
                )}

                {/* 6. Inventory & Fulfillment Settings (isPreorder, isAdjust, isExternalFulfillment) */}
                <div className="sm:col-span-12 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Fulfillment & Inventory Settings
                  </span>
                  <div className={`grid grid-cols-1 ${selectedReason === 'PARTIAL_PRODUCT' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4 items-start`}>
                    {/* isPreorder Checkbox */}
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300 pt-1">
                      <input
                        type="checkbox"
                        checked={isPreorder}
                        onChange={(e) => setIsPreorder(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Pre-order Reshipment (isPreorder)</span>
                    </label>

                    {/* isAdjust Checkbox (Displayed ONLY when PARTIAL_PRODUCT is selected; otherwise hidden from frontend and passed as true by default) */}
                    {selectedReason === 'PARTIAL_PRODUCT' && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/80 space-y-1">
                        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-emerald-900 dark:text-emerald-200">
                          <input
                            type="checkbox"
                            checked={isAdjust}
                            onChange={(e) => setIsAdjust(e.target.checked)}
                            className="h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>Inventory Auto-Adjust (isAdjust)</span>
                        </label>
                        <p className="text-[10px] text-emerald-700 dark:text-emerald-300 pl-6.5">
                          Defaults to checked (true). Uncheck if inventory should not be adjusted.
                        </p>
                      </div>
                    )}

                    {/* isExternalFulfillment Checkbox & Type dropdown */}
                    <div className="space-y-2">
                      <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300 pt-1">
                        <input
                          type="checkbox"
                          checked={isExternalFulfillment}
                          onChange={(e) => setIsExternalFulfillment(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                        />
                        <span>External Fulfillment (isExternalFulfillment)</span>
                      </label>

                      {isExternalFulfillment && (
                        <div className="pt-1 space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            External Fulfillment Type
                          </label>
                          <select
                            value={externalFulfillmentType}
                            onChange={(e) => setExternalFulfillmentType(Number(e.target.value))}
                            className="w-full text-xs font-semibold px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                          >
                            <option value={1}>1 = EXTERNAL_SUPPLIER (External Supplier)</option>
                            <option value={2}>2 = ECOMMERCE_DIRECT (Ecommerce Direct Fulfillment)</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 7. Logistics Row: Courier Partner (Search Dropdown), Ship Mode, AWB / Waybill Number (3 columns) */}
                {/* 7a. Courier Selection - Optional (Search Dropdown via GET /courier/serviceable-couriers?pincode={pincode}&shipMode={shipMode}) */}
                <div className="sm:col-span-5 space-y-1">
                  <CourierSearchSelect
                    label="Courier Partner"
                    couriers={serviceableCouriers}
                    selectedId={selectedServiceableCourierId}
                    onSelect={handleSelectServiceableCourier}
                    loading={loadingServiceableCouriers}
                    shipModeBadge={preferredShipmentMode}
                    pincodeInfo={consigneeForm.pincode}
                    placeholder={
                      loadingServiceableCouriers
                        ? 'Loading serviceable couriers...'
                        : serviceableCouriers.length === 0
                        ? (consigneeForm.pincode ? 'No serviceable couriers for pincode' : 'Enter pincode to load couriers')
                        : '-- Select / Search Courier Partner --'
                    }
                  />
                  {loadingCourierDetails && (
                    <span className="text-[10px] text-blue-500 font-semibold block">
                      Resolving courier details (GET /courier/services/{selectedServiceableCourierId})...
                    </span>
                  )}
                </div>

                {/* 7b. Ship Mode - Optional (Auto-populated from GET /courier/services/{id}) */}
                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Ship Mode <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={shipMode}
                    onChange={(e) => setShipMode(e.target.value)}
                    placeholder="e.g. SURFACE, DP, AIR"
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 7c. AWB Tracking Number Input - Optional */}
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    AWB / Waybill Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={awbInput}
                    onChange={(e) => setAwbInput(e.target.value)}
                    placeholder="Enter AWB number..."
                    className="w-full text-xs font-bold font-mono px-3 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* 7. Remarks */}
                <div className="sm:col-span-12 space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Remarks / Dispatch Notes
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Enter reshipment justification or internal packing remarks..."
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  disabled={submittingReship || !canSubmitReship}
                  className={`h-[44px] px-6 rounded-xl text-xs font-bold flex items-center gap-2 text-white shadow-md transition-all cursor-pointer ${
                    !canSubmitReship
                      ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-60'
                      : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-emerald-500/20'
                  }`}
                >
                  {submittingReship ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>Submitting Reshipment...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Submit Reshipment Order</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Match Order Selection Modal */}
      <OrderSelectionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        matches={searchMatches}
        selectedMatch={selectedMatch}
        onSelect={handleSelectMatch}
        onConfirm={() => {
          if (selectedMatch) {
            handleSelectMatch(selectedMatch);
          }
        }}
      />

      {/* Reshipment Response Popup Modal */}
      <ReshipSuccessModal
        isOpen={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        onProceedToWorkflow={() => {
          setSuccessModalOpen(false);
          setShowCreateForm(false);
          setTimeout(() => {
            document.getElementById('reship-workflow-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 50);
        }}
        data={submitSuccessResult}
        courierList={serviceableCouriers}
      />

      {/* Mark As Expected Return Modal */}
      <MarkExpectedReturnModal
        isOpen={expectedReturnModalOpen}
        onClose={() => setExpectedReturnModalOpen(false)}
        executionId={resolvedExecutionId}
        executionRefNo={resolvedExecutionRefNo}
        orderRefNo={eligibilityData?.orderRefNo || selectedMatch?.orderRefNo}
        onSuccess={async () => {
          if (eligibilityData?.childOrderId) {
            await fetchEligibility(eligibilityData.childOrderId);
          }
        }}
      />

      {/* Mark as Courier Lost Modal */}
      <MarkCourierLostModal
        isOpen={markLostModalOpen}
        onClose={() => setMarkLostModalOpen(false)}
        executionRefNo={resolvedExecutionRefNo}
        orderRefNo={eligibilityData?.orderRefNo || selectedMatch?.orderRefNo}
        onSuccess={async () => {
          if (eligibilityData?.childOrderId) {
            await fetchEligibility(eligibilityData.childOrderId);
          }
        }}
      />
    </div>
  );
}
