'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  QrCode,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Package,
  User,
  MapPin,
  Upload,
  Camera,
  X,
  Truck,
  ChevronDown,
  ChevronUp,
  Undo2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import Modal from '@/components/ui/Modal';
import { courierReturnService, MediaUploadResponse } from '@/services/courierReturnApi';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
} from '@/services/statusCheckReport.service';
import { orderExceptionsService, CourierItem } from '@/services/orderExceptions.service';

interface ReversePickupReason {
  code: string;
  description: string;
}

interface ReversePickupEligibilityData {
  allowed: boolean;
  reason?: string | null;
  childOrderId?: number;
  parentOrderId?: number;
  childOrderRefNo?: string | null;
  orderRefNo?: string | null;
  sourceExecutionId?: number;
  sourceExecutionRefNo?: string | null;
  sourceExecutionStatus?: number;
  sourceExecutionStatusName?: string | null;
  sourceAwbNumber?: string | null;
  sourceCourierId?: number | null;
  executionQty?: number | null;
  previousReversePickupCount?: number | null;
}

interface ReversePickupResponseData {
  id?: number;
  childOrderId?: number;
  sourceExecutionId?: number;
  executionRefNo?: string;
  reversePickupRefNo?: string;
  executionStatus?: number;
  executionType?: number;
  executionQty?: number;
  reasonCode?: string;
  remarks?: string;
  customerMediaUrls?: string[];
  courierId?: number;
  awbNumber?: string;
  trackingUrl?: string;
  reversePickupDate?: string;
  reverseDeliveryDate?: string;
  [key: string]: unknown;
}

interface AddressFormState {
  customerFirstName: string;
  customerLastName: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  addressLine3: string;
  addressLine4: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

const emptyAddressForm = (): AddressFormState => ({
  customerFirstName: '',
  customerLastName: '',
  mobile: '',
  alternateMobile: '',
  email: '',
  addressLine1: '',
  addressLine2: '',
  addressLine3: '',
  addressLine4: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
});

const isVideoUrl = (url: string): boolean => {
  const lower = url.toLowerCase();
  return (
    lower.includes('.mp4') ||
    lower.includes('.webm') ||
    lower.includes('.mov') ||
    lower.includes('video')
  );
};

export default function ReversePickupClient() {
  // Search & lookup state
  const [identifier, setIdentifier] = useState<string>('');
  const [lookingUp, setLookingUp] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<StatusCheckReportDetails | null>(null);
  const [eligibility, setEligibility] = useState<ReversePickupEligibilityData | null>(null);

  // Reference data
  const [reasons, setReasons] = useState<ReversePickupReason[]>([]);
  const [loadingReasons, setLoadingReasons] = useState<boolean>(false);
  const [couriers, setCouriers] = useState<CourierItem[]>([]);

  // Form fields
  const [reasonCode, setReasonCode] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [executionQty, setExecutionQty] = useState<number>(1);
  const [customerMediaUrls, setCustomerMediaUrls] = useState<string[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState<boolean>(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Optional courier & address overrides
  const [showOverrides, setShowOverrides] = useState<boolean>(false);
  const [courierId, setCourierId] = useState<string>('');
  const [awbNo, setAwbNo] = useState<string>('');
  const [trackingUrl, setTrackingUrl] = useState<string>('');
  const [addressForm, setAddressForm] = useState<AddressFormState>(emptyAddressForm());

  // Submit & response popup state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [resultModal, setResultModal] = useState<{
    open: boolean;
    passed: boolean;
    message: string;
    data: ReversePickupResponseData | null;
  }>({
    open: false,
    passed: false,
    message: '',
    data: null,
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  // Load reasons and active couriers on mount
  const loadReasons = async () => {
    setLoadingReasons(true);
    try {
      const res = await axiosInstance.get('/order/execution/reverse-pickup/reasons', {
        headers: { Accept: '*/*' },
      });
      const list = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
          ? res.data
          : [];
      setReasons(list);
    } catch (err) {
      console.error('Failed to load reverse pickup reasons:', err);
      toast.error('Failed to load reverse pickup reasons');
    } finally {
      setLoadingReasons(false);
    }
  };

  useEffect(() => {
    loadReasons();
    orderExceptionsService
      .getAllCouriers()
      .then(setCouriers)
      .catch(() => {});
    searchInputRef.current?.focus();
  }, []);

  const handleClear = () => {
    setIdentifier('');
    setLookupError(null);
    setOrderDetails(null);
    setEligibility(null);
    setReasonCode('');
    setRemarks('');
    setExecutionQty(1);
    setCustomerMediaUrls([]);
    setCourierId('');
    setAwbNo('');
    setTrackingUrl('');
    setAddressForm(emptyAddressForm());
    setShowOverrides(false);
    searchInputRef.current?.focus();
  };

  // Lookup order via status-check + validate reverse-pickup eligibility
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      setLookupError('Please enter or scan a Reference Identifier.');
      return;
    }

    setLookingUp(true);
    setLookupError(null);
    setOrderDetails(null);
    setEligibility(null);

    try {
      const rawDetails = await statusCheckReportService.getStatusCheckDetails(cleanId);
      if (
        !rawDetails ||
        (!rawDetails.executionId && !rawDetails.childOrderId && !rawDetails.orderRefNo)
      ) {
        const notFoundMsg = `No order execution found for "${cleanId}". Please verify the identifier.`;
        setLookupError(notFoundMsg);
        toast.error(notFoundMsg);
        return;
      }

      const enriched = await statusCheckReportService.enrichStatusCheckItem(rawDetails);
      setOrderDetails(enriched);

      // Prefill customer & address fields
      setAddressForm({
        customerFirstName: enriched.customerFirstName || '',
        customerLastName: enriched.customerLastName || '',
        mobile: enriched.mobile || '',
        alternateMobile: enriched.alternateMobile || '',
        email: enriched.email || '',
        addressLine1: enriched.addressLine1 || '',
        addressLine2: enriched.addressLine2 || '',
        addressLine3: enriched.addressLine3 || '',
        addressLine4: enriched.addressLine4 || '',
        landmark: enriched.landmark || '',
        city: enriched.city || '',
        state: enriched.state || '',
        pincode: enriched.pincode || '',
        country: enriched.country || 'India',
      });

      const resolvedChildOrderId = enriched.childOrderId;
      if (!resolvedChildOrderId) {
        const missingChildMsg =
          'Order found, but childOrderId is missing in status-check response for eligibility validation.';
        setLookupError(missingChildMsg);
        toast.error(missingChildMsg);
        return;
      }

      // Validate eligibility using childOrderId from status-check response
      const eligRes = await axiosInstance.get(
        `/order/execution/reverse-pickup/eligibility/${resolvedChildOrderId}`,
        {
          headers: { Accept: '*/*' },
        }
      );

      const eligData: ReversePickupEligibilityData | undefined = eligRes.data?.data ?? eligRes.data;
      if (!eligData || typeof eligData.allowed !== 'boolean') {
        const invalidEligMsg =
          eligRes.data?.message || 'Unable to parse eligibility check response.';
        setLookupError(invalidEligMsg);
        toast.error(invalidEligMsg);
        return;
      }

      setEligibility(eligData);
      setExecutionQty(
        Number(eligData.executionQty ?? enriched.executionQty ?? enriched.quantity ?? 1) || 1
      );

      if (eligData.allowed) {
        toast.success('Order is eligible for Reverse Pickup.');
      } else {
        toast.warning(eligData.reason || 'Order is not eligible for Reverse Pickup.');
      }
    } catch (err: any) {
      console.error('Reverse pickup lookup/eligibility error:', err);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to fetch order or eligibility details for "${cleanId}".`;
      setLookupError(errMsg);
      toast.error(errMsg);
    } finally {
      setLookingUp(false);
    }
  };

  // Media file upload (same upload service as /admin/orders/rto/return-intake, file upload only)
  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingMedia(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const res: MediaUploadResponse = await courierReturnService.uploadMediaProof(file);
        const url = res.publicUrl || res.url;
        if (url) {
          uploadedUrls.push(url);
        }
      }

      if (uploadedUrls.length > 0) {
        setCustomerMediaUrls((prev) => [...prev, ...uploadedUrls]);
        toast.success(
          `${uploadedUrls.length} media file${uploadedUrls.length > 1 ? 's' : ''} uploaded successfully!`
        );
      } else {
        toast.error('Upload completed but no media URL was returned.');
      }
    } catch (err: any) {
      toast.error(`Failed to upload media proof: ${err?.message || 'Server error'}`);
    } finally {
      setUploadingMedia(false);
      if (mediaInputRef.current) {
        mediaInputRef.current.value = '';
      }
    }
  };

  const handleRemoveMediaUrl = (index: number) => {
    setCustomerMediaUrls((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Submit Create Reverse Pickup
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!orderDetails || !eligibility) {
      toast.error('Please search and verify an order first.');
      return;
    }

    if (!eligibility.allowed) {
      toast.error(eligibility.reason || 'Order is not eligible for Reverse Pickup.');
      return;
    }

    if (!reasonCode) {
      toast.error('Please select a Reverse Pickup reason.');
      return;
    }

    const resolvedChildOrderId = Number(eligibility.childOrderId ?? orderDetails.childOrderId);
    const resolvedSourceExecutionId = Number(
      eligibility.sourceExecutionId ?? orderDetails.executionId
    );

    if (!resolvedChildOrderId || !resolvedSourceExecutionId) {
      toast.error('Missing childOrderId or sourceExecutionId.');
      return;
    }

    const payload: Record<string, unknown> = {
      childOrderId: resolvedChildOrderId,
      sourceExecutionId: resolvedSourceExecutionId,
      reasonCode,
      remarks: remarks.trim(),
      customerMediaUrls,
      executionQty: Number(executionQty) || 1,
    };

    if (courierId) payload.courierId = Number(courierId);
    if (awbNo.trim()) payload.awbNo = awbNo.trim();
    if (trackingUrl.trim()) payload.trackingUrl = trackingUrl.trim();

    if (addressForm.customerFirstName.trim())
      payload.customerFirstName = addressForm.customerFirstName.trim();
    if (addressForm.customerLastName.trim())
      payload.customerLastName = addressForm.customerLastName.trim();
    if (addressForm.mobile.trim()) payload.mobile = addressForm.mobile.trim();
    if (addressForm.alternateMobile.trim())
      payload.alternateMobile = addressForm.alternateMobile.trim();
    if (addressForm.email.trim()) payload.email = addressForm.email.trim();
    if (addressForm.addressLine1.trim()) payload.addressLine1 = addressForm.addressLine1.trim();
    if (addressForm.addressLine2.trim()) payload.addressLine2 = addressForm.addressLine2.trim();
    if (addressForm.addressLine3.trim()) payload.addressLine3 = addressForm.addressLine3.trim();
    if (addressForm.addressLine4.trim()) payload.addressLine4 = addressForm.addressLine4.trim();
    if (addressForm.landmark.trim()) payload.landmark = addressForm.landmark.trim();
    if (addressForm.city.trim()) payload.city = addressForm.city.trim();
    if (addressForm.state.trim()) payload.state = addressForm.state.trim();
    if (addressForm.pincode.trim()) payload.pincode = addressForm.pincode.trim();
    if (addressForm.country.trim()) payload.country = addressForm.country.trim();

    setSubmitting(true);
    try {
      const response = await axiosInstance.post('/order/execution/reverse-pickup', payload, {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });

      const body = response.data || {};
      const passed = body.success !== false;

      setResultModal({
        open: true,
        passed,
        message:
          body.message ||
          (passed ? 'Reverse Pickup created successfully.' : 'Reverse Pickup request failed.'),
        data: body.data || null,
      });
    } catch (err: any) {
      const errData = err?.response?.data;
      const errMsg =
        errData?.message || errData?.error || err?.message || 'Failed to create Reverse Pickup.';

      setResultModal({
        open: true,
        passed: false,
        message: errMsg,
        data: errData?.data || null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const fullCustomerName = [
    addressForm.customerFirstName || orderDetails?.customerFirstName,
    addressForm.customerLastName || orderDetails?.customerLastName,
  ]
    .filter(Boolean)
    .join(' ');

  const formattedAddress = [
    addressForm.addressLine1,
    addressForm.addressLine2,
    addressForm.addressLine3,
    addressForm.landmark,
    addressForm.city,
    addressForm.state,
    addressForm.pincode,
    addressForm.country,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="w-full space-y-5">
      {/* TOP SEARCH BAR CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
        <form onSubmit={handleSearch} className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>
                Scan Barcode / Enter Any Reference Identifier{' '}
                <span className="text-red-500">*</span>
              </span>
            </label>
            {(orderDetails || identifier) && (
              <button
                type="button"
                onClick={handleClear}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Reset Screen</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <input
                ref={searchInputRef}
                type="text"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setLookupError(null);
                }}
                placeholder="Scan package barcode or enter Child Order Ref, AWB, Pack Ref, Order Ref, Execution ID..."
                className="w-full h-11 rounded-xl border-2 border-violet-200 dark:border-violet-900/60 bg-slate-50/50 dark:bg-slate-800/70 pl-4 pr-9 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:border-violet-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-all"
              />
              {identifier && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title="Clear"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!identifier.trim() || lookingUp}
              className="h-11 px-6 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer shrink-0"
            >
              {lookingUp ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
              <span>{lookingUp ? 'Checking Eligibility...' : 'Lookup & Check Eligibility'}</span>
            </button>
          </div>

          {lookupError && (
            <div className="mt-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{lookupError}</span>
            </div>
          )}
        </form>
      </div>

      {/* WORKSPACE BODY (Shown once an order lookup succeeds or shows empty helper state) */}
      {!orderDetails && !lookingUp && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-violet-50 dark:bg-violet-950/30 flex items-center justify-center text-violet-600 dark:text-violet-400">
            <Undo2 size={26} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Search an Order to Initiate Reverse Pickup
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Enter an Order Ref No, Child Order Ref No, Execution Ref No, Pack Ref No, or AWB Number
            above to verify Reverse Pickup eligibility and proceed.
          </p>
        </div>
      )}

      {orderDetails && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: ELIGIBILITY & ORDER DETAILS (5 Columns) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Eligibility Result Card */}
            {eligibility && (
              <div
                className={`rounded-2xl border p-4 shadow-2xs ${
                  eligibility.allowed
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {eligibility.allowed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                            eligibility.allowed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {eligibility.allowed ? 'Eligible' : 'Not Eligible'}
                        </span>
                        {eligibility.sourceExecutionStatusName && (
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/60 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700">
                            {eligibility.sourceExecutionStatusName}
                            {eligibility.sourceExecutionStatus !== undefined
                              ? ` (${eligibility.sourceExecutionStatus})`
                              : ''}
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs font-semibold mt-2 leading-relaxed ${
                          eligibility.allowed
                            ? 'text-emerald-800 dark:text-emerald-200'
                            : 'text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        {eligibility.allowed
                          ? eligibility.reason ||
                            'Order is eligible to create a Reverse Pickup request.'
                          : eligibility.reason || 'Order is not eligible for Reverse Pickup.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Child Order ID</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {eligibility.childOrderId ?? orderDetails.childOrderId ?? '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      Source Execution ID
                    </span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {eligibility.sourceExecutionId ?? orderDetails.executionId ?? '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      Source Execution Ref
                    </span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      {eligibility.sourceExecutionRefNo || orderDetails.executionRefNo || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      Previous Reverse Pickups
                    </span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {eligibility.previousReversePickupCount ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Order & Product Overview Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Package size={14} className="text-violet-600 dark:text-violet-400" />
                  Order & Product Details
                </span>
                <span className="text-[11px] font-mono font-semibold text-violet-600 dark:text-violet-400">
                  {orderDetails.orderRefNo || eligibility?.orderRefNo || '-'}
                </span>
              </div>

              <div className="p-4 space-y-3.5 text-xs">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Product
                  </span>
                  <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                    {orderDetails.productName || orderDetails.clientProductName || 'N/A'}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    SKU: {orderDetails.productCode || orderDetails.clientProductCode || '-'} &bull;
                    Qty:{' '}
                    {eligibility?.executionQty ??
                      orderDetails.executionQty ??
                      orderDetails.quantity ??
                      1}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Child Order Ref
                    </span>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {eligibility?.childOrderRefNo || orderDetails.childOrderRefNo || '-'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Client
                    </span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                      {orderDetails.resolvedClientName || orderDetails.clientName || '-'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Courier
                    </span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {orderDetails.courierName ||
                        (eligibility?.sourceCourierId
                          ? `Courier #${eligibility.sourceCourierId}`
                          : '-')}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Source AWB
                    </span>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {eligibility?.sourceAwbNumber || orderDetails.awbNumber || '-'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <User size={12} />
                    <span>Customer & Pickup Address</span>
                  </div>
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    {fullCustomerName || 'N/A'}{' '}
                    {addressForm.mobile && (
                      <span className="font-mono font-medium text-slate-500 ml-1">
                        ({addressForm.mobile})
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed flex items-start gap-1.5">
                    <MapPin size={13} className="shrink-0 mt-0.5 text-slate-400" />
                    <span>{formattedAddress || 'No address details available'}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: CREATE REVERSE PICKUP FORM (7 Columns) */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Undo2 size={16} />
                <h2 className="text-xs font-bold uppercase tracking-wider">
                  Reverse Pickup Request Form
                </h2>
              </div>
              {eligibility && (
                <span className="text-[11px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full">
                  Exec #{eligibility.sourceExecutionId ?? orderDetails.executionId}
                </span>
              )}
            </div>

            <div className="p-5 space-y-5">
              {/* 1. Reverse Pickup Reason */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Reverse Pickup Reason <span className="text-red-500">*</span>
                  </label>
                  {loadingReasons && (
                    <span className="text-[11px] text-violet-600 flex items-center gap-1">
                      <Loader2 size={11} className="animate-spin" /> Loading reasons...
                    </span>
                  )}
                </div>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  <option value="">-- Select Reverse Pickup Reason --</option>
                  {reasons.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.description} ({r.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Media File Selection & Upload (Same upload model as Return Intake, no webcam) */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                    <span>Customer Media Proof (Photo / Video)</span>
                  </label>
                  {uploadingMedia ? (
                    <span className="text-xs text-violet-600 dark:text-violet-400 flex items-center gap-1 font-semibold">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {customerMediaUrls.length} uploaded
                    </span>
                  )}
                </div>

                <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-violet-500 rounded-xl bg-white dark:bg-slate-900/60 cursor-pointer transition-colors">
                  <Upload className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Click to select photo or video files
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Supports images &amp; videos (you can select one or multiple files)
                  </span>
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    disabled={uploadingMedia}
                    onChange={handleMediaUpload}
                    className="hidden"
                  />
                </label>

                {customerMediaUrls.length > 0 && (
                  <div className="space-y-2">
                    {customerMediaUrls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="flex items-center justify-between gap-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-900 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isVideoUrl(url) ? (
                            <div className="w-9 h-9 rounded bg-slate-100 dark:bg-slate-800 border flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                              VID
                            </div>
                          ) : (
                            <img
                              src={url}
                              alt={`Proof ${idx + 1}`}
                              onClick={() => setLightboxUrl(url)}
                              className="w-9 h-9 rounded object-cover cursor-pointer border shrink-0"
                            />
                          )}
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline truncate font-mono text-[11px] flex items-center gap-1"
                          >
                            <span className="truncate">{url}</span>
                            <ExternalLink size={11} className="shrink-0" />
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveMediaUrl(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                          title="Remove media"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Quantity & Remarks */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Pickup Qty
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={executionQty}
                    onChange={(e) => setExecutionQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Enter reverse pickup reason notes or customer inspection remarks..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* 4. Optional Courier & Address Overrides */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOverrides(!showOverrides)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Truck size={14} className="text-slate-500" />
                    Optional Pickup Address &amp; Courier Overrides
                  </span>
                  {showOverrides ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showOverrides && (
                  <div className="p-4 space-y-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Courier (Optional)
                        </label>
                        <select
                          value={courierId}
                          onChange={(e) => setCourierId(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
                        >
                          <option value="">Default / Auto</option>
                          {couriers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.courierName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          AWB No (Optional)
                        </label>
                        <input
                          type="text"
                          value={awbNo}
                          onChange={(e) => setAwbNo(e.target.value)}
                          placeholder="Optional AWB"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Tracking URL (Optional)
                        </label>
                        <input
                          type="text"
                          value={trackingUrl}
                          onChange={(e) => setTrackingUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          First Name
                        </label>
                        <input
                          type="text"
                          value={addressForm.customerFirstName}
                          onChange={(e) =>
                            setAddressForm((prev) => ({
                              ...prev,
                              customerFirstName: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Last Name
                        </label>
                        <input
                          type="text"
                          value={addressForm.customerLastName}
                          onChange={(e) =>
                            setAddressForm((prev) => ({
                              ...prev,
                              customerLastName: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Mobile
                        </label>
                        <input
                          type="text"
                          value={addressForm.mobile}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, mobile: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Alternate Mobile
                        </label>
                        <input
                          type="text"
                          value={addressForm.alternateMobile}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, alternateMobile: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={addressForm.email}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, email: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Address Line 1
                        </label>
                        <input
                          type="text"
                          value={addressForm.addressLine1}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, addressLine1: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Address Line 2
                        </label>
                        <input
                          type="text"
                          value={addressForm.addressLine2}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, addressLine2: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Address Line 3
                        </label>
                        <input
                          type="text"
                          value={addressForm.addressLine3}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, addressLine3: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Address Line 4 / Landmark
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={addressForm.addressLine4}
                            placeholder="Line 4"
                            onChange={(e) =>
                              setAddressForm((prev) => ({ ...prev, addressLine4: e.target.value }))
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                          <input
                            type="text"
                            value={addressForm.landmark}
                            placeholder="Landmark"
                            onChange={(e) =>
                              setAddressForm((prev) => ({ ...prev, landmark: e.target.value }))
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          City
                        </label>
                        <input
                          type="text"
                          value={addressForm.city}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, city: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          State
                        </label>
                        <input
                          type="text"
                          value={addressForm.state}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, state: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Pincode
                        </label>
                        <input
                          type="text"
                          value={addressForm.pincode}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, pincode: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Country
                        </label>
                        <input
                          type="text"
                          value={addressForm.country}
                          onChange={(e) =>
                            setAddressForm((prev) => ({ ...prev, country: e.target.value }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Action */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                {eligibility && !eligibility.allowed ? (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Creation blocked: Order is not eligible (
                    {eligibility.reason || 'Ineligible status'}).
                  </p>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Creates Reverse Pickup execution (Type 4, Status 16) with RPU reference.
                  </span>
                )}

                <button
                  type="submit"
                  disabled={!eligibility?.allowed || !reasonCode || submitting || uploadingMedia}
                  className="w-full sm:w-auto h-10 px-6 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Creating Reverse Pickup...</span>
                    </>
                  ) : (
                    <>
                      <Undo2 size={14} />
                      <span>Create Reverse Pickup</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* RESULT STATUS POPUP (PASS / FAIL) */}
      <Modal
        open={resultModal.open}
        onClose={() => setResultModal((prev) => ({ ...prev, open: false }))}
        title={resultModal.passed ? 'Reverse Pickup Created' : 'Reverse Pickup Failed'}
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            {resultModal.passed && (
              <button
                type="button"
                onClick={() => {
                  setResultModal((prev) => ({ ...prev, open: false }));
                  handleClear();
                }}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                New Reverse Pickup
              </button>
            )}
            <button
              type="button"
              onClick={() => setResultModal((prev) => ({ ...prev, open: false }))}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              Close
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-3 ${
              resultModal.passed
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
            }`}
          >
            {resultModal.passed ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <div>
              <span
                className={`inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1 ${
                  resultModal.passed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                Status: {resultModal.passed ? 'PASS' : 'FAIL'}
              </span>
              <p
                className={`text-xs font-semibold ${
                  resultModal.passed
                    ? 'text-emerald-800 dark:text-emerald-200'
                    : 'text-rose-800 dark:text-rose-200'
                }`}
              >
                {resultModal.message}
              </p>
            </div>
          </div>

          {resultModal.data && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block">Reverse Pickup Ref No</span>
                <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                  {resultModal.data.reversePickupRefNo || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Execution Ref No</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                  {resultModal.data.executionRefNo || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Execution ID</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {resultModal.data.id ?? '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Reason Code</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {resultModal.data.reasonCode || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Execution Status / Type</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {resultModal.data.executionStatus ?? '-'} / Type{' '}
                  {resultModal.data.executionType ?? '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Qty / AWB</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {resultModal.data.executionQty ?? '-'} / {resultModal.data.awbNumber || '-'}
                </span>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* IMAGE LIGHTBOX MODAL */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-slate-800 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X size={16} />
            </button>
            <img
              src={lightboxUrl}
              alt="Media Proof Preview"
              className="max-h-[80vh] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
