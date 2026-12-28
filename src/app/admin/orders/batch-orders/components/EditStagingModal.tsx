'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Loader2, MapPin, Plus, Check, Building2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import axiosInstance from '@/lib/axios';
import { StagingErrorOrder } from '@/types/batchOrder';
import { batchOrderService } from '@/services/batchOrder.service';
import { DEFAULT_INDIAN_STATES } from '@/app/admin/orders/master-config/pincode-registry/components/PincodeRegistryClient';

const getStateCode = (stateName?: string | null): string => {
  if (!stateName) return '';
  const clean = stateName.trim().toLowerCase();
  const match = DEFAULT_INDIAN_STATES.find(
    (s) => s.stateName.toLowerCase() === clean || s.stateCode === clean
  );
  if (match) return match.stateCode;
  const partial = DEFAULT_INDIAN_STATES.find((s) =>
    s.stateName.toLowerCase().includes(clean) || clean.includes(s.stateName.toLowerCase())
  );
  return partial ? partial.stateCode : '';
};

interface PostalOfficeItem {
  Name: string;
  Description?: string;
  BranchType?: string;
  DeliveryStatus?: string;
  Circle?: string;
  District?: string;
  Division?: string;
  Region?: string;
  Block?: string;
  State?: string;
  Country?: string;
  Pincode?: string;
}

interface EditStagingModalProps {
  isOpen: boolean;
  onClose: () => void;
  stagingOrder: StagingErrorOrder | null;
  onSuccess: (updatedOrder: StagingErrorOrder) => void;
  categoryId?: string;
}

export const EditStagingModal: React.FC<EditStagingModalProps> = ({
  isOpen,
  onClose,
  stagingOrder,
  onSuccess,
  categoryId,
}) => {
  const [formData, setFormData] = useState<Partial<StagingErrorOrder>>({});
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingToMaster, setAddingToMaster] = useState(false);
  const [masterAddedSuccess, setMasterAddedSuccess] = useState(false);
  const [postalOffices, setPostalOffices] = useState<PostalOfficeItem[]>([]);
  const [loadingPostal, setLoadingPostal] = useState(false);
  const [postalDistrict, setPostalDistrict] = useState<string>('');
  const [postalState, setPostalState] = useState<string>('');
  const [postalError, setPostalError] = useState<string | null>(null);

  // Auto-fetch post offices sharing this pincode from India Post API
  useEffect(() => {
    const rawPin = (formData.pincode || stagingOrder?.pincode || '').trim();
    if (!isOpen || rawPin.length !== 6 || !/^\d{6}$/.test(rawPin)) {
      setPostalOffices([]);
      setPostalDistrict('');
      setPostalState('');
      setPostalError(null);
      return;
    }

    let isMounted = true;
    setLoadingPostal(true);
    setPostalError(null);

    fetch(`https://api.postalpincode.in/pincode/${rawPin}`)
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (Array.isArray(data) && data[0]?.Status === 'Success' && Array.isArray(data[0]?.PostOffice)) {
          const list = data[0].PostOffice as PostalOfficeItem[];
          list.sort((a, b) => a.Name.localeCompare(b.Name));
          setPostalOffices(list);
          const dist = list[0]?.District || '';
          const st = list[0]?.State || '';
          setPostalDistrict(dist);
          setPostalState(st);

          setFormData((prev) => ({
            ...prev,
            state: prev.state || st,
          }));
        } else {
          setPostalOffices([]);
          setPostalDistrict('');
          setPostalState('');
          setPostalError(data?.[0]?.Message || 'No postal records found');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('Failed to fetch postal offices:', err);
        setPostalOffices([]);
        setPostalError('Unable to connect to Postal API');
      })
      .finally(() => {
        if (isMounted) setLoadingPostal(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, formData.pincode, stagingOrder?.pincode]);

  const handleSelectCity = (cityName: string) => {
    setFormData((prev) => ({
      ...prev,
      city: cityName,
      state: prev.state || postalState || '',
    }));
    toast.success(`City filled as "${cityName}"`);
  };

  // Derive effective category if not explicitly passed
  const effectiveCategoryId = useMemo(() => {
    if (categoryId) return categoryId;
    const code = (stagingOrder?.errorCode || '').toUpperCase();
    const msg = (stagingOrder?.remarks || stagingOrder?.errorMessage || '').toLowerCase();
    if (code.includes('PINCODE') || code.includes('CITY') || msg.includes('pincode') || msg.includes('city')) {
      return 'pincode';
    }
    if (code.includes('MOBILE') || msg.includes('mobile')) return 'mobile';
    if (code.includes('PRODUCT') || msg.includes('product')) return 'product';
    if (code.includes('ADDRESS') || msg.includes('address')) return 'address';
    if (code.includes('PRICE') || msg.includes('price')) return 'price';
    return 'general';
  }, [categoryId, stagingOrder]);

  const handleAddPincodeToMaster = async (): Promise<boolean> => {
    if (!stagingOrder) return false;
    const rawPin = (formData.pincode || stagingOrder.pincode || '').trim();
    const rawCity = (formData.city || stagingOrder.city || '').trim();
    const rawState = (formData.state || stagingOrder.state || '').trim();
    const resolvedStateCode = getStateCode(rawState) || '97';

    if (!rawPin || rawPin.length < 6) {
      toast.error('Please enter a valid 6-digit Pincode before adding to master.');
      return false;
    }
    if (!rawCity) {
      toast.error('Please enter a City Name before adding to master.');
      return false;
    }
    if (!rawState) {
      toast.error('Please select or enter State Name before adding to master.');
      return false;
    }

    const payload = {
      pincode: rawPin,
      cityName: rawCity,
      stateName: rawState,
      stateCode: resolvedStateCode,
    };

    console.log('🚀 ========================================================');
    console.log('🚀 [ADD PINCODE TO MASTER - API REQUEST]');
    console.log('📍 Endpoint: POST /order/pincode');
    console.log('📄 Request Payload Object:', payload);
    console.log('📄 RAW JSON Payload String (Copyable for Swagger/cURL):');
    console.log(JSON.stringify(payload, null, 2));
    console.log('🚀 ========================================================');

    setAddingToMaster(true);
    const toastId = toast.loading(`Adding pincode ${payload.pincode} to Master Registry...`);

    try {
      const response = await axiosInstance.post('/order/pincode', payload);

      console.log('✅ ========================================================');
      console.log('✅ [ADD PINCODE TO MASTER - API RESPONSE SUCCESS]');
      console.log('📍 Endpoint: POST /order/pincode');
      console.log('📊 HTTP Status:', response.status, response.statusText);
      console.log('📄 Response Data Object:', response.data);
      console.log('📄 RAW JSON Response String:');
      console.log(JSON.stringify(response.data, null, 2));
      console.log('✅ ========================================================');

      toast.dismiss(toastId);
      toast.success(`Pincode ${payload.pincode} (${payload.cityName}, ${payload.stateName}) added to Master Registry!`);
      setMasterAddedSuccess(true);
      return true;
    } catch (err: any) {
      console.error('❌ ========================================================');
      console.error('❌ [ADD PINCODE TO MASTER - API ERROR]');
      console.error('📍 Endpoint: POST /order/pincode');
      console.error('⚠️ HTTP Status Code:', err.response?.status);
      console.error('⚠️ Server Error Message:', err.response?.data?.message || err.message);
      console.error('⚠️ Full Server Error Response Data:', err.response?.data);
      console.error('📄 Payload that caused error:', payload);
      console.error('❌ ========================================================');

      toast.dismiss(toastId);
      const errMsg = err.response?.data?.message || err.message || 'Failed to add pincode to master';
      if (typeof errMsg === 'string' && errMsg.toLowerCase().includes('already exist')) {
        toast.info(`Pincode ${payload.pincode} is already present in Master Registry.`);
        setMasterAddedSuccess(true);
        return true;
      }

      toast.error(`Master Add Error: ${errMsg}`);
      return false;
    } finally {
      setAddingToMaster(false);
    }
  };

  useEffect(() => {
    if (stagingOrder) {
      const rawCustomerName = (stagingOrder.customerName || '').trim();
      const nameParts = rawCustomerName ? rawCustomerName.split(/\s+/) : [];
      const initFirstName = stagingOrder.customerFirstName || nameParts[0] || '';
      const initLastName = stagingOrder.customerLastName || nameParts.slice(1).join(' ') || '';

      const apiQty = stagingOrder.quantity ?? stagingOrder.orderQuantity ?? (stagingOrder as any).qty ?? 0;

      setFormData({
        ...stagingOrder,
        stagingId: stagingOrder.stagingId,
        clientOrderNo: stagingOrder.clientOrderNo || '',
        customerName: rawCustomerName || [initFirstName, initLastName].filter(Boolean).join(' ') || '',
        customerFirstName: initFirstName,
        customerLastName: initLastName,
        mobile: stagingOrder.mobile || '',
        alternateMobile: stagingOrder.alternateMobile || '',
        email: stagingOrder.email || '',
        clientProductCode: stagingOrder.clientProductCode || '',
        clientProductName: stagingOrder.clientProductName || stagingOrder.productName || (stagingOrder as any).productTitle || '',
        quantity: apiQty,
        orderQuantity: apiQty,
        addressLine1: stagingOrder.addressLine1 || '',
        addressLine2: stagingOrder.addressLine2 || '',
        addressLine3: stagingOrder.addressLine3 || '',
        addressLine4: stagingOrder.addressLine4 || '',
        landmark: stagingOrder.landmark || '',
        city: stagingOrder.city || '',
        pincode: stagingOrder.pincode || '',
        state: stagingOrder.state || '',
        clientUnitPrice: stagingOrder.clientUnitPrice ?? stagingOrder.price ?? 0,
        totalPrice: stagingOrder.totalPrice ?? 0,
        remarks: stagingOrder.remarks || '',
      });
      setErrorMsg(null);
      setMasterAddedSuccess(false);
    }
  }, [stagingOrder]);

  if (!isOpen || !stagingOrder) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'quantity' || name === 'orderQuantity') {
      const numVal = value === '' ? 0 : parseInt(value, 10);
      setFormData((prev) => ({
        ...prev,
        quantity: isNaN(numVal) ? 0 : numVal,
        orderQuantity: isNaN(numVal) ? 0 : numVal,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    let firstName = formData.customerFirstName || stagingOrder.customerFirstName || '';
    let lastName = formData.customerLastName || stagingOrder.customerLastName || '';

    if (formData.customerName) {
      const parts = formData.customerName.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }

    const rawQtyVal = Number(formData.quantity ?? formData.orderQuantity ?? stagingOrder.quantity ?? stagingOrder.orderQuantity ?? 0);
    const finalQty = isNaN(rawQtyVal) ? 0 : rawQtyVal;

    const rawPincode = (formData.pincode ?? stagingOrder.pincode ?? '').trim();
    const rawCity = (formData.city ?? stagingOrder.city ?? '').trim();
    const rawState = (formData.state ?? stagingOrder.state ?? '').trim();

    // 1. If effective category is pincode OR a valid 6-digit pincode is being updated/added:
    // Call POST /order/pincode to ensure the pincode is registered in the master database
    if (effectiveCategoryId === 'pincode' || (rawPincode && rawPincode.length === 6 && (rawCity || rawState))) {
      console.log('📌 [SYNCING PINCODE TO MASTER REGISTRY BEFORE STAGING UPDATE]');
      await handleAddPincodeToMaster();
    }

    // Build complete payload matching exact PUT /order/staging/{stagingId} schema
    const updatePayload = {
      clientOrderNo: formData.clientOrderNo || stagingOrder.clientOrderNo || '',
      clientOrderLineNo: formData.clientOrderLineNo || stagingOrder.clientOrderLineNo || '',
      clientProductCode: formData.clientProductCode || stagingOrder.clientProductCode || '',
      clientProductName: formData.clientProductName || stagingOrder.clientProductName || stagingOrder.productName || '',
      quantity: finalQty,
      customerFirstName: firstName,
      customerLastName: lastName,
      mobile: formData.mobile || stagingOrder.mobile || '',
      alternateMobile: formData.alternateMobile || stagingOrder.alternateMobile || '',
      email: formData.email || stagingOrder.email || '',
      addressLine1: formData.addressLine1 !== undefined ? formData.addressLine1 : (stagingOrder.addressLine1 || ''),
      addressLine2: formData.addressLine2 !== undefined ? formData.addressLine2 : (stagingOrder.addressLine2 || ''),
      addressLine3: formData.addressLine3 !== undefined ? formData.addressLine3 : (stagingOrder.addressLine3 || ''),
      addressLine4: formData.addressLine4 !== undefined ? formData.addressLine4 : (stagingOrder.addressLine4 || ''),
      landmark: formData.landmark !== undefined ? formData.landmark : (stagingOrder.landmark || ''),
      city: rawCity,
      state: rawState,
      pincode: rawPincode,
      clientUnitPrice: Number(formData.clientUnitPrice ?? stagingOrder.clientUnitPrice ?? formData.price ?? stagingOrder.price ?? 0),
      totalPrice: Number(formData.totalPrice ?? stagingOrder.totalPrice ?? 0),
      remarks: formData.remarks || stagingOrder.remarks || '',
    };

    console.log('🚀 ========================================================');
    console.log('🚀 [UPDATE STAGING ROW - API REQUEST]');
    console.log('📍 Endpoint: PUT /order/staging/' + stagingOrder.stagingId);
    console.log('📦 Staging ID:', stagingOrder.stagingId);
    console.log('🏷️ Effective Category:', effectiveCategoryId);
    console.log('📄 Request Payload Object:', updatePayload);
    console.log('📄 RAW JSON Payload String (Copyable for Swagger/cURL):');
    console.log(JSON.stringify(updatePayload, null, 2));
    console.log('🚀 ========================================================');

    try {
      // 1. Save inline updates to staging row with complete API schema
      const updateRes = await batchOrderService.updateStagingRow(stagingOrder.stagingId, updatePayload as any);
      console.log('✅ ========================================================');
      console.log('✅ [UPDATE STAGING ROW - API RESPONSE SUCCESS]');
      console.log('📍 Endpoint: PUT /order/staging/' + stagingOrder.stagingId);
      console.log('📄 Response Body / Data Object:', updateRes);
      console.log('📄 RAW JSON Response String:');
      console.log(JSON.stringify(updateRes, null, 2));
      console.log('✅ ========================================================');

      // 2. Revalidate staging row immediately
      let revalidateRes: any = null;
      try {
        console.log('🔄 ========================================================');
        console.log('🔄 [REVALIDATE STAGING ROW - API REQUEST]');
        console.log('📍 Endpoint: POST /order/staging/revalidate/' + stagingOrder.stagingId);
        console.log('📦 Staging ID:', stagingOrder.stagingId);
        console.log('🔄 ========================================================');

        revalidateRes = await batchOrderService.revalidateStagingRow(stagingOrder.stagingId);
        console.log('✅ ========================================================');
        console.log('✅ [REVALIDATE STAGING ROW - API RESPONSE SUCCESS]');
        console.log('📍 Endpoint: POST /order/staging/revalidate/' + stagingOrder.stagingId);
        console.log('📄 Response Body / Data Object:', revalidateRes);
        console.log('📄 RAW JSON Response String:');
        console.log(JSON.stringify(revalidateRes, null, 2));
        console.log('✅ ========================================================');
      } catch (revalidateErr: any) {
        console.warn('⚠️ ========================================================');
        console.warn('⚠️ [REVALIDATE STAGING ROW - WARNING/ERROR]');
        console.warn('📍 Endpoint: POST /order/staging/revalidate/' + stagingOrder.stagingId);
        console.warn('⚠️ HTTP Status Code:', revalidateErr?.response?.status);
        console.warn('⚠️ Server Response Message:', revalidateErr?.response?.data?.message || revalidateErr.message);
        console.warn('⚠️ Server Response Data Object:', revalidateErr?.response?.data);
        console.warn('⚠️ ========================================================');
      }

      toast.success(`Staging Record #${stagingOrder.stagingId} updated successfully!`);
      onSuccess(revalidateRes?.data || { ...stagingOrder, ...updatePayload });
      onClose();
    } catch (err: any) {
      console.error('❌ ========================================================');
      console.error('❌ [STAGING ROW EDIT FAILED - API ERROR]');
      console.error('📍 Failed Staging ID:', stagingOrder.stagingId);
      console.error('📍 Endpoint: PUT /order/staging/' + stagingOrder.stagingId);
      console.error('⚠️ HTTP Status Code:', err.response?.status);
      console.error('⚠️ Server Error Message:', err.response?.data?.message || err.message);
      console.error('⚠️ Full Server Error Response Data:', err.response?.data);
      console.error('📄 Payload that caused error:');
      console.log(JSON.stringify(updatePayload, null, 2));
      console.error('❌ ========================================================');
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to update staging row.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Edit Staging Record #{stagingOrder.stagingId}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {stagingOrder.remarks ? `Error Remark: ${typeof stagingOrder.remarks === 'object' && stagingOrder.remarks !== null ? ((stagingOrder.remarks as any).reason || (stagingOrder.remarks as any).message || JSON.stringify(stagingOrder.remarks)) : stagingOrder.remarks}` : 'Correct row details inline'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-600 dark:bg-red-950/50 dark:text-red-400">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {effectiveCategoryId === 'mobile' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="mobile"
                    value={formData.mobile || ''}
                    onChange={handleChange}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Alternate Mobile
                  </label>
                  <input
                    type="text"
                    name="alternateMobile"
                    value={formData.alternateMobile || ''}
                    onChange={handleChange}
                    placeholder="Optional alternate mobile"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>
          ) : effectiveCategoryId === 'customer' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="customerName"
                  value={formData.customerName || [formData.customerFirstName, formData.customerLastName].filter(Boolean).join(' ') || ''}
                  onChange={handleChange}
                  placeholder="Enter Full Customer Name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          ) : effectiveCategoryId === 'pincode' ? (
            <div className="space-y-4">
              {/* Complete Address for Reference (Label Information, not in text field) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Complete Address (Reference):</span>
                </div>
                <div className="text-xs text-slate-800 dark:text-slate-200 font-medium leading-relaxed bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/60 rounded-lg p-2.5 select-text shadow-2xs">
                  {(() => {
                    const fullAddress = [
                      formData.addressLine1 ?? stagingOrder.addressLine1,
                      formData.addressLine2 ?? stagingOrder.addressLine2,
                      formData.addressLine3 ?? stagingOrder.addressLine3,
                      formData.addressLine4 ?? stagingOrder.addressLine4,
                      formData.landmark ?? stagingOrder.landmark,
                      formData.city ?? stagingOrder.city,
                      formData.pincode ?? stagingOrder.pincode,
                    ]
                      .filter((p) => p && String(p).trim() !== '')
                      .join(', ');
                    return fullAddress || <span className="text-slate-400 italic">No address details available</span>;
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pincode <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="pincode"
                      maxLength={6}
                      value={formData.pincode || ''}
                      onChange={handleChange}
                      placeholder="6-digit Pincode"
                      className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                    />
                    {loadingPostal && (
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Searching post offices...</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Postal Locations Helper Banner & Quick-Select */}
              <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/60 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950 dark:text-indigo-200">
                    <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Post Offices Sharing Pincode {formData.pincode || stagingOrder.pincode}</span>
                    {loadingPostal && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 ml-1" />}
                  </div>
                  {postalOffices.length > 0 && (
                    <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/60 px-2.5 py-0.5 rounded-full">
                      {postalOffices.length} post offices found
                    </span>
                  )}
                </div>

                {postalOffices.length > 0 ? (
                  <div className="space-y-2.5">
                    {/* Select Dropdown */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        Choose to fill City:
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleSelectCity(e.target.value);
                        }}
                        className="flex-1 h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded-lg text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
                      >
                        <option value="">-- Select Post Office / City ({postalOffices.length} locations) --</option>
                        {postalDistrict && (
                          <option value={postalDistrict}>
                            🏛️ District: {postalDistrict}
                          </option>
                        )}
                        {postalOffices.map((po, idx) => (
                          <option key={`po-opt-${idx}-${po.Name}`} value={po.Name}>
                            {po.Name} {po.BranchType ? `(${po.BranchType})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quick Click Badges / Pills */}
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1.5 flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        <span>Quick 1-Click Fill Suggestions:</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                        {postalDistrict && (
                          <button
                            type="button"
                            onClick={() => handleSelectCity(postalDistrict)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              formData.city?.toLowerCase() === postalDistrict.toLowerCase()
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-300'
                                : 'bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                            }`}
                            title={`Click to fill City as ${postalDistrict}`}
                          >
                            <span>🏛️ {postalDistrict}</span>
                            <span className="text-[9px] opacity-80 font-normal">(District)</span>
                            {formData.city?.toLowerCase() === postalDistrict.toLowerCase() && (
                              <Check className="h-3 w-3 ml-0.5" />
                            )}
                          </button>
                        )}
                        {postalOffices.map((po, idx) => {
                          const isSelected = formData.city?.toLowerCase() === po.Name.toLowerCase();
                          return (
                            <button
                              key={`po-chip-${idx}-${po.Name}`}
                              type="button"
                              onClick={() => handleSelectCity(po.Name)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs ring-2 ring-blue-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400'
                              }`}
                              title={`Click to fill City as ${po.Name}`}
                            >
                              <span>{po.Name}</span>
                              {isSelected && <Check className="h-3 w-3 ml-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : loadingPostal ? (
                  <div className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-2 py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Fetching post offices and district for PIN {formData.pincode}...</span>
                  </div>
                ) : postalError ? (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                    {postalError}. You can type the City and State manually below.
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter a valid 6-digit Pincode to view all matching Post Offices & Cities.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="city"
                    list="postal-cities-datalist"
                    value={formData.city || ''}
                    onChange={handleChange}
                    placeholder="City Name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <datalist id="postal-cities-datalist">
                    {postalDistrict && <option value={postalDistrict}>{postalDistrict} (District)</option>}
                    {postalOffices.map((po, idx) => (
                      <option key={`dl-po-${idx}-${po.Name}`} value={po.Name}>
                        {po.Name} {po.BranchType ? `(${po.BranchType})` : ''}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="state"
                    list="indian-states-datalist"
                    value={formData.state || ''}
                    onChange={handleChange}
                    placeholder="Select or Type State"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <datalist id="indian-states-datalist">
                    {DEFAULT_INDIAN_STATES.map((s) => (
                      <option key={s.stateCode} value={s.stateName}>
                        {s.stateName} ({s.stateCode})
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Master Pincode Registry Add Action Box */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-blue-50/80 border border-blue-200 dark:bg-blue-950/40 dark:border-blue-800/80">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span>Add to Master Pincode Registry</span>
                      {masterAddedSuccess && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          <Check className="h-3 w-3" /> Added in Master
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Invokes <code>POST /order/pincode</code> so this pincode passes validation globally
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={addingToMaster || !formData.pincode || formData.pincode.length < 6}
                  onClick={handleAddPincodeToMaster}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-all cursor-pointer shrink-0"
                >
                  {addingToMaster ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Adding to Master...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Pincode in Master</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : effectiveCategoryId === 'product' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Client Product Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="clientProductCode"
                  value={formData.clientProductCode || ''}
                  onChange={handleChange}
                  placeholder="Enter Product Code"
                  className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product Name Reference
                </label>
                <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                  {stagingOrder.clientProductName || stagingOrder.productName || (stagingOrder as any).productTitle || 'N/A'}
                </div>
              </div>
            </div>
          ) : effectiveCategoryId === 'address' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  name="customerName"
                  value={formData.customerName || [formData.customerFirstName, formData.customerLastName].filter(Boolean).join(' ') || ''}
                  onChange={handleChange}
                  placeholder="Enter Customer Name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Address Line 1 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="addressLine1"
                  value={formData.addressLine1 || ''}
                  onChange={handleChange}
                  placeholder="Enter Address Line 1"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Address Line 2
                </label>
                <input
                  type="text"
                  name="addressLine2"
                  value={formData.addressLine2 || ''}
                  onChange={handleChange}
                  placeholder="Enter Address Line 2"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Address Line 3
                </label>
                <input
                  type="text"
                  name="addressLine3"
                  value={formData.addressLine3 || ''}
                  onChange={handleChange}
                  placeholder="Enter Address Line 3"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Address Line 4
                </label>
                <input
                  type="text"
                  name="addressLine4"
                  value={formData.addressLine4 || ''}
                  onChange={handleChange}
                  placeholder="Enter Address Line 4"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Landmark
                </label>
                <input
                  type="text"
                  name="landmark"
                  value={formData.landmark || ''}
                  onChange={handleChange}
                  placeholder="Enter Landmark"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          ) : (
            /* DEFAULT / GENERAL EDIT FORM */
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Order No
                  </label>
                  <input
                    type="text"
                    name="clientOrderNo"
                    value={formData.clientOrderNo || ''}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Quantity <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    name="quantity"
                    min={0}
                    value={formData.quantity ?? formData.orderQuantity ?? 0}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-mono font-bold text-blue-700 focus:border-blue-600 focus:outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    name="customerName"
                    value={formData.customerName || [formData.customerFirstName, formData.customerLastName].filter(Boolean).join(' ') || ''}
                    onChange={handleChange}
                    placeholder="Enter Customer Name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Product Code
                  </label>
                  <input
                    type="text"
                    name="clientProductCode"
                    value={formData.clientProductCode || ''}
                    onChange={handleChange}
                    placeholder="Enter Product Code"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save & Revalidate
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
