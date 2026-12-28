'use client';
import React, { useState, useEffect } from 'react';
import { X, Layers, Loader2, ArrowUpDown, Scale, ShieldCheck, Tag } from 'lucide-react';
import axiosInstance from '@/lib/axios';
import { toast } from 'sonner';
import { CourierService, CourierServiceFormData } from '@/types/courierService';
import { CourierPartner } from '@/types/courier';
import { toRenderableText } from './CourierConfigClient';

interface CourierServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  courier: CourierPartner | null;
  serviceToEdit?: CourierService | null;
}

const INITIAL_FORM: CourierServiceFormData = {
  courierId: 0,
  serviceCode: '',
  serviceName: '',
  serviceType: 'SURFACE',
  description: '',
  attributes: '',
  sequenceNumber: 1,
  priorityType: 'COURIER_SEQUENCE',
  maxAssignPerDay: 50,
  minWeight: 0.1,
  maxWeight: 10,
  status: true,
};

const PRIORITY_TYPE_OPTIONS = [
  { value: 'COURIER_SEQUENCE', label: 'COURIER_SEQUENCE (By Sequence Order)' },
  { value: 'CHEAPEST', label: 'CHEAPEST (By Lowest Rate Card Price)' },
  { value: 'FASTEST', label: 'FASTEST (By Shortest Delivery TAT)' },
  { value: 'MANUAL', label: 'MANUAL (Manual Priority Assignment)' },
];

export default function CourierServiceModal({
  isOpen,
  onClose,
  onSuccess,
  courier,
  serviceToEdit,
}: CourierServiceModalProps) {
  const [formData, setFormData] = useState<CourierServiceFormData>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [fetchingDetails, setFetchingDetails] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;

    if (serviceToEdit) {
      setFormData({
        courierId: serviceToEdit.courierId || courier?.id || 0,
        serviceCode: toRenderableText(serviceToEdit.serviceCode, ''),
        serviceName: toRenderableText(serviceToEdit.serviceName, ''),
        serviceType: serviceToEdit.serviceType || 'SURFACE',
        description: toRenderableText(serviceToEdit.description, ''),
        attributes: toRenderableText(serviceToEdit.attributes, ''),
        sequenceNumber: serviceToEdit.sequenceNumber != null ? serviceToEdit.sequenceNumber : 1,
        priorityType: serviceToEdit.priorityType || 'COURIER_SEQUENCE',
        maxAssignPerDay: serviceToEdit.maxAssignPerDay != null ? serviceToEdit.maxAssignPerDay : 50,
        minWeight: serviceToEdit.minWeight != null ? serviceToEdit.minWeight : 0.1,
        maxWeight: serviceToEdit.maxWeight != null ? serviceToEdit.maxWeight : 10,
        status: serviceToEdit.status !== false,
      });

      // Fetch fresh details from GET /courier/services/{id} if editing
      if (serviceToEdit.id) {
        setFetchingDetails(true);
        axiosInstance
          .get(`/courier/services/${serviceToEdit.id}`)
          .then((res) => {
            const data = res.data?.data || res.data;
            if (data && typeof data === 'object') {
              setFormData({
                courierId: data.courierId || serviceToEdit.courierId || courier?.id || 0,
                serviceCode: toRenderableText(data.serviceCode, ''),
                serviceName: toRenderableText(data.serviceName, ''),
                serviceType: data.serviceType || 'SURFACE',
                description: toRenderableText(data.description, ''),
                attributes: toRenderableText(data.attributes, ''),
                sequenceNumber: data.sequenceNumber != null ? data.sequenceNumber : 1,
                priorityType: data.priorityType || 'COURIER_SEQUENCE',
                maxAssignPerDay: data.maxAssignPerDay != null ? data.maxAssignPerDay : 50,
                minWeight: data.minWeight != null ? data.minWeight : 0.1,
                maxWeight: data.maxWeight != null ? data.maxWeight : 10,
                status: data.status !== false,
              });
            }
          })
          .catch((err) => {
            console.warn('Could not fetch fresh service detail from server, using existing row data:', err);
          })
          .finally(() => {
            setFetchingDetails(false);
          });
      }
    } else {
      setFormData({
        ...INITIAL_FORM,
        courierId: courier?.id || 0,
        sequenceNumber: 1,
        priorityType: 'COURIER_SEQUENCE',
        maxAssignPerDay: 50,
        minWeight: 0.1,
        maxWeight: 10,
        status: true,
      });
      setFetchingDetails(false);
    }
  }, [serviceToEdit, courier, isOpen]);

  if (!isOpen) return null;

  const handleInputChange = (field: keyof CourierServiceFormData, value: any) => {
    if (field === 'serviceCode') {
      value = String(value).toUpperCase();
    }
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.serviceCode.trim()) {
      toast.error('Service Code is required');
      return;
    }

    if (!formData.serviceName.trim()) {
      toast.error('Service Name is required');
      return;
    }

    // Weight range validation
    if (
      formData.minWeight !== '' &&
      formData.minWeight != null &&
      formData.maxWeight !== '' &&
      formData.maxWeight != null &&
      Number(formData.minWeight) > Number(formData.maxWeight)
    ) {
      toast.error('Min Weight cannot be greater than Max Weight');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(serviceToEdit ? 'Updating Courier Service...' : 'Creating Courier Service...');

    const payload = {
      courierId: courier?.id || formData.courierId,
      serviceCode: formData.serviceCode.trim().toUpperCase(),
      serviceName: formData.serviceName.trim(),
      serviceType: formData.serviceType || 'SURFACE',
      description: formData.description?.trim() || '',
      attributes: formData.attributes?.trim() || 'string',
      sequenceNumber:
        formData.sequenceNumber === '' || formData.sequenceNumber == null
          ? 1
          : Number(formData.sequenceNumber),
      priorityType: formData.priorityType?.trim() || 'COURIER_SEQUENCE',
      maxAssignPerDay:
        formData.maxAssignPerDay === '' || formData.maxAssignPerDay == null
          ? 50
          : Number(formData.maxAssignPerDay),
      minWeight:
        formData.minWeight === '' || formData.minWeight == null
          ? 0.1
          : Number(formData.minWeight),
      maxWeight:
        formData.maxWeight === '' || formData.maxWeight == null
          ? 10
          : Number(formData.maxWeight),
      status: formData.status !== false,
    };

    try {
      if (serviceToEdit) {
        await axiosInstance.put(`/courier/services/${serviceToEdit.id}`, payload);
        toast.success('Courier Service updated successfully!', { id: toastId });
      } else {
        await axiosInstance.post('/courier/services', payload);
        toast.success('Courier Service created successfully!', { id: toastId });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Failed to save service:', err);
      const errMsg = err.response?.data?.message || 'Failed to save courier service.';
      toast.error(errMsg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden my-8 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary-light-bg)] text-[var(--primary)] flex items-center justify-center font-bold">
              <Layers size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">
                  {serviceToEdit ? `Edit Service: ${serviceToEdit.serviceName}` : 'Create Courier Service'}
                </h2>
                {fetchingDetails && (
                  <span className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                    <Loader2 size={12} className="animate-spin" /> Fetching latest...
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {courier?.courierName ? `Carrier: ${courier.courierName} (${courier.courierCode})` : 'Configure shipping mode and operational service attributes'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Courier Name (Read-only) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Courier Partner
            </label>
            <input
              type="text"
              readOnly
              value={`${courier?.courierName || 'Courier Partner'} (${courier?.courierCode || 'ID: ' + formData.courierId})`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-not-allowed"
            />
          </div>

          {/* Section 1: Service Basics (2 columns) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Service Code */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Service Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.serviceCode}
                onChange={(e) => handleInputChange('serviceCode', e.target.value)}
                placeholder="e.g. DLRY_SURFACE or BLUEDART_AIR"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                required
              />
            </div>

            {/* Service Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Service Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.serviceName}
                onChange={(e) => handleInputChange('serviceName', e.target.value)}
                placeholder="e.g. Delhivery Surface"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                required
              />
            </div>

            {/* Service Type Dropdown */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Service Type (Ship Mode) <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.serviceType}
                onChange={(e) => handleInputChange('serviceType', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
                required
              >
                <option value="SURFACE">SURFACE</option>
                <option value="DP">DP (Direct Air/Prepaid)</option>
                <option value="EXPRESS">EXPRESS</option>
                <option value="AIR">AIR</option>
                <option value="BOTH">BOTH (Surface & Air)</option>
                {formData.serviceType && !['SURFACE', 'DP', 'EXPRESS', 'AIR', 'BOTH'].includes(formData.serviceType) && (
                  <option value={formData.serviceType}>{formData.serviceType}</option>
                )}
              </select>
            </div>

            {/* Priority Type Dropdown */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Priority Type
              </label>
              <select
                value={formData.priorityType || 'COURIER_SEQUENCE'}
                onChange={(e) => handleInputChange('priorityType', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
              >
                {PRIORITY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {formData.priorityType && !PRIORITY_TYPE_OPTIONS.some((o) => o.value === formData.priorityType) && (
                  <option value={formData.priorityType}>{formData.priorityType}</option>
                )}
              </select>
            </div>
          </div>

          {/* Section 2: Sequence & Allocation Limits (3 columns) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              <ArrowUpDown size={14} className="text-blue-600 dark:text-blue-400" />
              <span>Assignment Rules & Quota</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Sequence Number */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sequence Number
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formData.sequenceNumber ?? ''}
                  onChange={(e) => handleInputChange('sequenceNumber', e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 1"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
                <span className="block text-[10px] text-slate-400 mt-1">Priority order in courier sequence</span>
              </div>

              {/* Max Assign Per Day */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Max Assign / Day
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formData.maxAssignPerDay ?? ''}
                  onChange={(e) => handleInputChange('maxAssignPerDay', e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 50"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
                <span className="block text-[10px] text-slate-400 mt-1">Daily order cap for this service</span>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={formData.status !== false ? 'true' : 'false'}
                  onChange={(e) => handleInputChange('status', e.target.value === 'true')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
                >
                  <option value="true">Active (Unblocked)</option>
                  <option value="false">Blocked</option>
                </select>
                <span className="block text-[10px] text-slate-400 mt-1">Controls availability in assignment</span>
              </div>
            </div>
          </div>

          {/* Section 3: Weight Constraints (2 columns) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              <Scale size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>Weight Restrictions (in Kilograms)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Min Weight */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Min Weight (kg)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.minWeight ?? ''}
                  onChange={(e) => handleInputChange('minWeight', e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 0.1"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
                <span className="block text-[10px] text-slate-400 mt-1">Minimum shipment parcel weight</span>
              </div>

              {/* Max Weight */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Max Weight (kg)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.maxWeight ?? ''}
                  onChange={(e) => handleInputChange('maxWeight', e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 10"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
                <span className="block text-[10px] text-slate-400 mt-1">Maximum shipment parcel weight</span>
              </div>
            </div>
          </div>

          {/* Section 4: Description & Custom Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="Standard surface shipping option..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-none"
              />
            </div>

            {/* Attributes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Attributes
              </label>
              <textarea
                rows={2}
                value={formData.attributes}
                onChange={(e) => handleInputChange('attributes', e.target.value)}
                placeholder="e.g. string or operational tags"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-none"
              />
            </div>
          </div>

          {/* Buttons */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-md transition-all hover:opacity-95 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {submitting && <Loader2 size={15} className="animate-spin" />}
              {serviceToEdit ? 'Save Changes' : 'Create Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
