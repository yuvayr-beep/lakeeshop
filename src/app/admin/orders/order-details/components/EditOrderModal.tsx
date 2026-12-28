'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Loader2,
  CheckCircle2,
  Building2,
  Package,
  MapPin,
  Phone,
  User,
  Hash,
  Calendar,
  AlertCircle,
  FileCheck2,
} from 'lucide-react';
import { toast } from 'sonner';
import { orderEditService } from '@/services/orderEdit.service';
import { ParentOrderDto, ChildOrderDto } from '@/types/orderEdit';

interface EditOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  order: any | null; // Can be a ParentOrderDto or result from statusCheck
}

interface AddressLines {
  line1: string;
  line2: string;
  line3: string;
  line4: string;
}

// Utility to robustly resolve address lines 1-4 across all backend DTO variants
const resolveAddress = (source: any): AddressLines => {
  if (!source || typeof source !== 'object') {
    return { line1: '', line2: '', line3: '', line4: '' };
  }

  const l1 =
    source.addressLine1 ||
    source.shipment_address_line1 ||
    source.address_line1 ||
    source.shippingAddressLine1 ||
    source.shipping_address_line1 ||
    source.customerAddressLine1 ||
    source.customer_address_line1 ||
    source.Address1 ||
    source.vorSTAddLine1 ||
    source.address1 ||
    '';

  const l2 =
    source.addressLine2 ||
    source.shipment_address_line2 ||
    source.address_line2 ||
    source.shippingAddressLine2 ||
    source.shipping_address_line2 ||
    source.customerAddressLine2 ||
    source.customer_address_line2 ||
    source.Address2 ||
    source.vorSTAddLine2 ||
    source.address2 ||
    '';

  const l3 =
    source.addressLine3 ||
    source.shipment_address_line3 ||
    source.address_line3 ||
    source.shippingAddressLine3 ||
    source.shipping_address_line3 ||
    source.customerAddressLine3 ||
    source.customer_address_line3 ||
    source.Address3 ||
    source.vorSTAddLine3 ||
    source.address3 ||
    '';

  const l4 =
    source.addressLine4 ||
    source.shipment_address_line4 ||
    source.address_line4 ||
    source.shippingAddressLine4 ||
    source.shipping_address_line4 ||
    source.customerAddressLine4 ||
    source.customer_address_line4 ||
    source.Address4 ||
    source.vorSTAddLine4 ||
    source.address4 ||
    '';

  if (l1 || l2 || l3 || l4) {
    return {
      line1: String(l1 || '').trim(),
      line2: String(l2 || '').trim(),
      line3: String(l3 || '').trim(),
      line4: String(l4 || '').trim(),
    };
  }

  // Fallback: check combined address strings
  const combined =
    source.address ||
    source.deliveryAddress ||
    source.delivery_address ||
    source.shippingAddress ||
    source.shipping_address ||
    source.shipmentAddress ||
    source.shipment_address ||
    source.customerAddress ||
    source.customer_address ||
    '';

  if (combined && typeof combined === 'string') {
    const parts = combined
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      line1: parts[0] || '',
      line2: parts[1] || '',
      line3: parts[2] || '',
      line4: parts.slice(3).join(', ') || '',
    };
  }

  return { line1: '', line2: '', line3: '', line4: '' };
};

export const EditOrderModal: React.FC<EditOrderModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  order,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Parent Order States (exact legacy fields + modern extensions)
  const [parentOrderId, setParentOrderId] = useState<number | null>(null);
  const [sourceName, setSourceName] = useState<string>(''); // vmcCltName
  const [orderRefNo, setOrderRefNo] = useState<string>(''); // vorOrdRefNo
  const [sourceOrderNo, setSourceOrderNo] = useState<string>(''); // vorCONum / SourceOrdID
  const [poNumber, setPoNumber] = useState<string>('');
  const [poDate, setPoDate] = useState<string>('');

  // Customer Contact Info (CustName, CustNo, CustAltNo, Email)
  const [customerFirstName, setCustomerFirstName] = useState<string>('');
  const [customerLastName, setCustomerLastName] = useState<string>('');
  const [mobile, setMobile] = useState<string>('');
  const [alternateMobile, setAlternateMobile] = useState<string>('');
  const [email, setEmail] = useState<string>('');

  // Delivery Address Info (Address1 - Address4, City, State, Pincode)
  const [addressLine1, setAddressLine1] = useState<string>('');
  const [addressLine2, setAddressLine2] = useState<string>('');
  const [addressLine3, setAddressLine3] = useState<string>('');
  const [addressLine4, setAddressLine4] = useState<string>('');
  const [landmark, setLandmark] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [state, setState] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');

  // Child Order Line Item States (vmProdCode, vmProdName, vorCOQuan)
  const [childOrderId, setChildOrderId] = useState<number | null>(null);
  const [productCode, setProductCode] = useState<string>('');
  const [productName, setProductName] = useState<string>('');
  const [clientProductCode, setClientProductCode] = useState<string>('');
  const [clientProductName, setClientProductName] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);

  // Full fetched object reference for safety
  const [rawParent, setRawParent] = useState<ParentOrderDto | null>(null);
  const [rawChild, setRawChild] = useState<ChildOrderDto | null>(null);

  // Load and pre-fill data when modal opens
  useEffect(() => {
    if (!isOpen || !order) return;

    // 1. Initial State Assignment from order prop
    let pId = order.parentOrderId || order.parent_order_id || null;
    setParentOrderId(pId);
    setChildOrderId(order.childOrderId || order.child_order_id || null);

    setSourceName(order.clientName || order.sourceName || order.vmcCltName || 'Client');
    setOrderRefNo(order.orderRefNo || order.executionRefNo || order.vorOrdRefNo || '');
    setSourceOrderNo(order.clientOrderNo || order.sourceOrderNo || order.vorCONum || '');
    setPoNumber(order.poNumber || order.po_number || '');
    setPoDate(order.poDate || order.po_date || '');

    // Split customer name if provided as single string
    const fullCustName =
      order.customerName ||
      order.person_to_deliver ||
      order.CustName ||
      order.vorCFName ||
      `${order.customerFirstName || ''} ${order.customerLastName || ''}`.trim();

    if (order.customerFirstName) {
      setCustomerFirstName(order.customerFirstName);
      setCustomerLastName(order.customerLastName || '');
    } else if (fullCustName) {
      const parts = fullCustName.split(' ');
      setCustomerFirstName(parts[0] || '');
      setCustomerLastName(parts.slice(1).join(' ') || '');
    }

    setMobile(order.mobile || order.CustNo || order.vorSTCMobNo || '');
    setAlternateMobile(order.alternateMobile || order.alternate_mobile || order.CustAltNo || order.vorSTCHomeNo || '');
    setEmail(order.email || order.emailId || order.vorSTEmailAdd || '');

    // Populate initial address using all variants
    const initAddr = resolveAddress(order);
    if (initAddr.line1) setAddressLine1(initAddr.line1);
    if (initAddr.line2) setAddressLine2(initAddr.line2);
    if (initAddr.line3) setAddressLine3(initAddr.line3);
    if (initAddr.line4) setAddressLine4(initAddr.line4);

    setLandmark(order.landmark || order.land_mark || '');
    setCity(order.city || order.City || order.destinationCity || order.vorSTAddCity || '');
    setState(order.state || order.State || order.destinationState || order.vorSTAddState || 'Maharashtra');
    setPincode(order.pincode || order.Pincode || order.zip || order.vorSTAddPin || '');

    // Line item fields
    setProductCode(order.productCode || order.product_code || order.vmProdCode || order.sku || '');
    setProductName(order.productName || order.product_name || order.vmProdName || order.alternate_product_name || '');
    setClientProductCode(order.clientProductCode || order.client_product_code || order.productCode || '');
    setClientProductName(order.clientProductName || order.client_product_name || order.productName || '');
    setQuantity(Number(order.quantity || order.order_qty || order.pack_qty || order.vorCOQuan || order.executionQty || 1));
    setUnitPrice(Number(order.clientUnitPrice || order.unitPrice || 0));

    // 2. Multi-tier Async Fetch to ensure complete Delivery Address & Parent Order Details
    const fetchLatestDetails = async () => {
      const lookupIdentifier =
        order.orderRefNo ||
        order.executionRefNo ||
        order.vorOrdRefNo ||
        order.clientOrderNo ||
        order.vorCONum ||
        (order.id && typeof order.id === 'string' && !order.id.startsWith('ord_') ? order.id : '');

      setLoading(true);
      try {
        let activeParentId = pId;

        // Tier 1: Look up execution details via /order/execution/lookup-details
        // This endpoint reliably yields shipment_address_line1-4, parent_order_id, child_order_id
        if (lookupIdentifier) {
          try {
            const lookup = await orderEditService.getOrderLookupDetails(lookupIdentifier);
            if (lookup && typeof lookup === 'object') {
              if (lookup.parent_order_id) {
                activeParentId = lookup.parent_order_id;
                setParentOrderId(lookup.parent_order_id);
              }
              if (lookup.child_order_id) {
                setChildOrderId(lookup.child_order_id);
              }
              const lAddr = resolveAddress(lookup);
              if (lAddr.line1) setAddressLine1(lAddr.line1);
              if (lAddr.line2) setAddressLine2(lAddr.line2);
              if (lAddr.line3) setAddressLine3(lAddr.line3);
              if (lAddr.line4) setAddressLine4(lAddr.line4);

              if (lookup.city) setCity(lookup.city);
              if (lookup.state) setState(lookup.state);
              if (lookup.zip) setPincode(lookup.zip);
              if (lookup.mobile) setMobile(lookup.mobile);
              if (lookup.email) setEmail(lookup.email);
              if (lookup.po_number) setPoNumber(lookup.po_number);
              if (lookup.person_to_deliver && !order.customerFirstName) {
                const parts = lookup.person_to_deliver.split(' ');
                setCustomerFirstName(parts[0] || '');
                setCustomerLastName(parts.slice(1).join(' ') || '');
              }
              if (lookup.product_code) setProductCode(lookup.product_code);
              if (lookup.product_name) setProductName(lookup.product_name);
              if (lookup.order_qty) setQuantity(Number(lookup.order_qty));
            }
          } catch (lookupErr) {
            console.warn('Execution lookup details query failed:', lookupErr);
          }
        }

        // Tier 2: If we still don't have parentOrderId, try getParentOrderByRef
        if (!activeParentId && (order.orderRefNo || lookupIdentifier)) {
          try {
            const pByRef = await orderEditService.getParentOrderByRef(order.orderRefNo || lookupIdentifier);
            if (pByRef && pByRef.id) {
              activeParentId = pByRef.id;
              setParentOrderId(pByRef.id);
              setRawParent(pByRef);
              const pRefAddr = resolveAddress(pByRef);
              if (pRefAddr.line1) setAddressLine1(pRefAddr.line1);
              if (pRefAddr.line2) setAddressLine2(pRefAddr.line2);
              if (pRefAddr.line3) setAddressLine3(pRefAddr.line3);
              if (pRefAddr.line4) setAddressLine4(pRefAddr.line4);
              if (pByRef.landmark) setLandmark(pByRef.landmark);
              if (pByRef.city) setCity(pByRef.city);
              if (pByRef.state) setState(pByRef.state);
              if (pByRef.pincode) setPincode(pByRef.pincode);
            }
          } catch {}
        }

        // Tier 3: Fetch fresh parent order and child orders using verified activeParentId
        if (activeParentId) {
          const [parentData, childList] = await Promise.allSettled([
            orderEditService.getParentOrder(activeParentId),
            orderEditService.getChildOrdersByParent(activeParentId),
          ]);

          if (parentData.status === 'fulfilled' && parentData.value) {
            const p = parentData.value;
            setRawParent(p);
            if (p.clientOrderNo) setSourceOrderNo(p.clientOrderNo);
            if (p.customerFirstName) setCustomerFirstName(p.customerFirstName);
            if (p.customerLastName) setCustomerLastName(p.customerLastName);
            if (p.mobile) setMobile(p.mobile);
            if (p.alternateMobile) setAlternateMobile(p.alternateMobile);
            if (p.email) setEmail(p.email);

            const pAddr = resolveAddress(p);
            if (pAddr.line1) setAddressLine1(pAddr.line1);
            if (pAddr.line2) setAddressLine2(pAddr.line2);
            if (pAddr.line3) setAddressLine3(pAddr.line3);
            if (pAddr.line4) setAddressLine4(pAddr.line4);

            if (p.landmark) setLandmark(p.landmark);
            if (p.city) setCity(p.city);
            if (p.state) setState(p.state);
            if (p.pincode) setPincode(p.pincode);
            if (p.poNumber) setPoNumber(p.poNumber);
            if (p.poDate) setPoDate(p.poDate);
          }

          if (childList.status === 'fulfilled' && Array.isArray(childList.value) && childList.value.length > 0) {
            const c = childList.value[0];
            setRawChild(c);
            setChildOrderId(c.id);
            if (c.productCode) setProductCode(c.productCode);
            if (c.productName) setProductName(c.productName);
            if (c.clientProductCode) setClientProductCode(c.clientProductCode);
            if (c.clientProductName) setClientProductName(c.clientProductName);
            if (c.quantity) setQuantity(c.quantity);
            if (c.clientUnitPrice) setUnitPrice(c.clientUnitPrice);
          }
        }
      } catch (err) {
        console.warn('Could not load fresh order state from backend:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchLatestDetails();
  }, [isOpen, order]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!sourceOrderNo.trim()) {
      toast.error('Source Order No is required');
      return;
    }
    if (!customerFirstName.trim()) {
      toast.error('Customer First Name is required');
      return;
    }
    if (!mobile.trim() || !/^\+?[0-9]{10,15}$/.test(mobile.trim())) {
      toast.error('Valid 10-digit mobile number is required');
      return;
    }
    if (!addressLine1.trim()) {
      toast.error('Address Line 1 is required');
      return;
    }
    if (!city.trim()) {
      toast.error('City is required');
      return;
    }
    if (!pincode.trim() || !/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      toast.error('Valid 6-digit Indian Pincode is required');
      return;
    }
    if (quantity < 1) {
      toast.error('Quantity must be at least 1');
      return;
    }

    setSubmitting(true);
    try {
      let pId = parentOrderId || (order ? order.parentOrderId || order.parent_order_id : null);
      if (!pId) {
        // Fallback attempt to resolve parentOrderId
        const refToSearch = orderRefNo || sourceOrderNo;
        if (refToSearch) {
          try {
            const lookup = await orderEditService.getOrderLookupDetails(refToSearch);
            if (lookup?.parent_order_id) {
              pId = lookup.parent_order_id;
              setParentOrderId(lookup.parent_order_id);
            }
          } catch {}
        }
      }

      if (!pId && order?.id && !String(order.id).startsWith('ord_')) {
        pId = order.id;
      }

      if (!pId) {
        throw new Error('Order identifier is missing.');
      }

      // 1. Update Parent Order
      const parentPayload = {
        ...(rawParent || {}),
        clientOrderNo: sourceOrderNo.trim(),
        customerFirstName: customerFirstName.trim(),
        customerLastName: customerLastName.trim() || undefined,
        mobile: mobile.trim(),
        alternateMobile: alternateMobile.trim() || undefined,
        email: email.trim() || undefined,
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim() || undefined,
        addressLine3: addressLine3.trim() || undefined,
        addressLine4: addressLine4.trim() || undefined,
        landmark: landmark.trim() || undefined,
        city: city.trim(),
        state: state.trim() || 'Maharashtra',
        pincode: pincode.trim(),
        poNumber: poNumber.trim() || undefined,
        poDate: poDate || undefined,
      };

      await orderEditService.updateParentOrder(pId, parentPayload as any);

      // 2. Update Child Order (if child ID or rawChild is available)
      const cId = childOrderId || rawChild?.id || (order ? order.childOrderId : null);
      if (cId) {
        const childPayload = {
          ...(rawChild || {}),
          parentOrderId: pId,
          quantity: Number(quantity),
          clientProductCode: clientProductCode.trim() || undefined,
          clientProductName: clientProductName.trim() || undefined,
        };
        try {
          await orderEditService.updateChildOrder(cId, childPayload as any);
        } catch (childErr) {
          console.warn('Child order update secondary error:', childErr);
        }
      }

      toast.success(`Order ${orderRefNo || sourceOrderNo} updated successfully!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Failed to update order details:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to update order.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden animate-in zoom-in-95 duration-150 my-6">
        
        {/* Header matching OrderDetails.php */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20">
              <FileCheck2 size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>Order Details</span>
                {orderRefNo && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    {orderRefNo}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Edit and update order information, customer address, product quantity, and PO metadata
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loading && (
              <span className="text-[11px] font-bold text-blue-600 flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" />
                Fetching...
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Form Body with exact fields from OrderDetails.php */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto custom-scrollbar">
          
          {/* SECTION 1: ORDER IDENTIFIERS (Source Name & Ref No Read-only, Source Order No Editable) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <Hash size={13} className="text-blue-600" />
              <span>Order Source & Identifiers</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Source Name (vmcCltName) - Readonly */}
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Source Name (Client)
                </label>
                <input
                  type="text"
                  readOnly
                  value={sourceName}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium cursor-not-allowed outline-none"
                />
              </div>

              {/* Order Ref No (vorOrdRefNo) - Readonly */}
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Order Ref No
                </label>
                <input
                  type="text"
                  readOnly
                  value={orderRefNo}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed outline-none"
                />
              </div>

              {/* Source Order No (SourceOrdID / vorCONum) - Editable */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Source Order No <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sourceOrderNo}
                  onChange={(e) => setSourceOrderNo(e.target.value)}
                  placeholder="e.g. ORD-2026-1001"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            {/* PO Info (Extensions from modern ERP) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200/50 dark:border-slate-800/60">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  PO Number (Optional)
                </label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  placeholder="e.g. PO-998877"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  PO Date (Optional)
                </label>
                <input
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: PRODUCT & QUANTITY (vmProdCode, vmProdName, vorCOQuan) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <Package size={13} className="text-amber-600" />
              <span>Product Line Item Details</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Product Code (vmProdCode) - Readonly */}
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Product Code
                </label>
                <input
                  type="text"
                  readOnly
                  value={productCode || clientProductCode}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono font-medium cursor-not-allowed outline-none"
                />
              </div>

              {/* Product Name (vmProdName) */}
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  value={clientProductName || productName}
                  onChange={(e) => setClientProductName(e.target.value)}
                  placeholder="Product Title"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium focus:ring-2 focus:ring-blue-500 outline-none truncate"
                />
              </div>

              {/* Product Quantity (vorCOQuan) - Editable */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Product Quantity <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-blue-600 dark:text-blue-400 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: CUSTOMER CONTACT (CustName, CustNo, CustAltNo, Email) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <User size={13} className="text-emerald-600" />
              <span>Customer Information</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Customer First Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerFirstName}
                  onChange={(e) => setCustomerFirstName(e.target.value)}
                  placeholder="e.g. Rahul"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Customer Last Name
                </label>
                <input
                  type="text"
                  value={customerLastName}
                  onChange={(e) => setCustomerLastName(e.target.value)}
                  placeholder="e.g. Sharma"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Contact Number (CustNo / vorSTCMobNo) */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit Mobile"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Alternate Contact Number (CustAltNo / vorSTCHomeNo) */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Alternate Contact Number
                </label>
                <input
                  type="text"
                  value={alternateMobile}
                  onChange={(e) => setAlternateMobile(e.target.value)}
                  placeholder="Optional Alternate Phone"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email ID
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: DELIVERY ADDRESS (Address1-4, City, Pincode) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <MapPin size={13} className="text-rose-600" />
              <span>Delivery Address Details</span>
            </div>

            {/* Address 1 & Address 2 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Address 1 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Flat / House No, Building Name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Address 2
                </label>
                <input
                  type="text"
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Street, Lane, Sector"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            {/* Address 3 & Address 4 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Address 3
                </label>
                <input
                  type="text"
                  value={addressLine3}
                  onChange={(e) => setAddressLine3(e.target.value)}
                  placeholder="Area / Locality"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Address 4
                </label>
                <input
                  type="text"
                  value={addressLine4}
                  onChange={(e) => setAddressLine4(e.target.value)}
                  placeholder="Sub-district / Colony"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            {/* City, State & Pincode */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  City <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="State"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Pincode <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="6-digit PIN"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer matching OrderDetails.php */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>Update Order</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
