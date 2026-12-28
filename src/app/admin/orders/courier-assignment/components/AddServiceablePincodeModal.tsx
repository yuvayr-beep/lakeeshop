'use client';

import React, { useState, useEffect } from 'react';
import { X, MapPin, Loader2, Check, Truck, Plus, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  courierAssignmentService,
  CourierPartnerOption,
  CourierServiceOption,
  AddServiceablePincodePayload,
} from '@/services/courierAssignment.service';

interface AddServiceablePincodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (addedPincodes: string[], serviceName?: string) => void;
  pincodes: string[];
  initialShipMode?: string;
  couriers: CourierPartnerOption[];
  services: CourierServiceOption[];
  loadingServices?: boolean;
}

export default function AddServiceablePincodeModal({
  isOpen,
  onClose,
  onSuccess,
  pincodes,
  initialShipMode = '',
  couriers,
  services,
  loadingServices = false,
}: AddServiceablePincodeModalProps) {
  const [courierServiceId, setCourierServiceId] = useState<string>('');
  const [pincodesList, setPincodesList] = useState<string[]>([]);
  const [singlePinInput, setSinglePinInput] = useState<string>('');
  const [expectedDeliveryDays, setExpectedDeliveryDays] = useState<number | string>(3);
  const [codAvailable, setCodAvailable] = useState<boolean>(false);
  const [prepaidAvailable, setPrepaidAvailable] = useState<boolean>(true);
  const [active, setActive] = useState<boolean>(true);

  // Submitting state and 1-by-1 progress
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submissionProgress, setSubmissionProgress] = useState<{
    current: number;
    total: number;
    currentPin: string;
  }>({ current: 0, total: 0, currentPin: '' });

  // Sync pincodes when modal opens
  useEffect(() => {
    if (isOpen) {
      const cleanPins = Array.from(
        new Set(
          (pincodes || [])
            .map((p) => String(p).trim())
            .filter((p) => /^\d{6}$/.test(p))
        )
      );
      setPincodesList(cleanPins);
      setSinglePinInput(cleanPins.length === 1 ? cleanPins[0] : '');
      setExpectedDeliveryDays(3);
      setCodAvailable(false);
      setPrepaidAvailable(true);
      setActive(true);
      setSubmissionProgress({ current: 0, total: 0, currentPin: '' });

      // Try to find a matching service with initialShipMode if available
      if (services.length > 0) {
        if (initialShipMode) {
          const match = services.find(
            (s) => s.serviceType?.toUpperCase() === initialShipMode.toUpperCase()
          );
          if (match) {
            setCourierServiceId(String(match.id));
            return;
          }
        }
        setCourierServiceId(String(services[0].id));
      } else {
        setCourierServiceId('');
      }
    }
  }, [isOpen, pincodes, initialShipMode, services]);

  if (!isOpen) return null;

  const isBulkMode = pincodesList.length > 1;

  const handleRemovePincode = (pinToRemove: string) => {
    setPincodesList((prev) => prev.filter((p) => p !== pinToRemove));
  };

  const validate = (): boolean => {
    if (!courierServiceId) {
      toast.error('Please select a Courier Service');
      return false;
    }

    if (!isBulkMode) {
      const pin = singlePinInput.trim();
      if (!pin) {
        toast.error('Pincode is required');
        return false;
      }
      if (!/^\d{6}$/.test(pin)) {
        toast.error('Please enter a valid 6-digit numeric Pincode (e.g. 136128)');
        return false;
      }
    } else {
      if (pincodesList.length === 0) {
        toast.error('At least one valid 6-digit pincode must be selected');
        return false;
      }
    }

    if (expectedDeliveryDays === '' || Number(expectedDeliveryDays) < 0) {
      toast.error('Please enter a valid Expected Delivery Days value');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    const targetPincodes = isBulkMode ? pincodesList : [singlePinInput.trim()];
    const selectedService = services.find((s) => String(s.id) === String(courierServiceId));
    const serviceLabel = selectedService
      ? `${selectedService.serviceName} (${selectedService.serviceCode})`
      : 'Courier Service';

    const addedPins: string[] = [];
    const failedPins: string[] = [];

    // Pass pincodes one by one to the API as requested
    for (let i = 0; i < targetPincodes.length; i++) {
      const pin = targetPincodes[i];
      setSubmissionProgress({
        current: i + 1,
        total: targetPincodes.length,
        currentPin: pin,
      });

      const payload: AddServiceablePincodePayload = {
        courierServiceId: Number(courierServiceId),
        pincode: pin,
        codAvailable: Boolean(codAvailable),
        prepaidAvailable: Boolean(prepaidAvailable),
        expectedDeliveryDays: Number(expectedDeliveryDays) || 3,
        active: Boolean(active),
      };

      try {
        await courierAssignmentService.addServiceablePincode(payload);
        addedPins.push(pin);
      } catch (err: any) {
        console.error(`Failed to add serviceable pincode ${pin}:`, err);
        failedPins.push(pin);
      }
    }

    setSubmitting(false);

    if (addedPins.length > 0) {
      toast.success(
        `Successfully configured ${addedPins.length} serviceable pincode(s) for ${serviceLabel}!`
      );
      onSuccess(addedPins, selectedService?.serviceName || serviceLabel);
      if (failedPins.length === 0) {
        onClose();
      } else {
        // Leave failed pins in list so user can review
        setPincodesList(failedPins);
        toast.error(
          `Failed to configure ${failedPins.length} pincode(s): ${failedPins.join(', ')}`
        );
      }
    } else {
      toast.error('Failed to configure the selected serviceable pincodes. Please try again.');
    }
  };

  // Group services by courier
  const groupedServices = couriers
    .map((courier) => {
      const courierServices = services.filter((s) => s.courierId === courier.id);
      return {
        courier,
        services: courierServices,
      };
    })
    .filter((group) => group.services.length > 0);

  // Ungrouped fallback services
  const ungroupedServices = services.filter(
    (s) => !couriers.some((c) => c.id === s.courierId)
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden my-8 flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <MapPin size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-white leading-tight">
                {isBulkMode
                  ? `Add Serviceable Pincodes (${pincodesList.length})`
                  : 'Add Serviceable Pincode'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isBulkMode
                  ? `Submit ${pincodesList.length} postal codes one-by-one to courier service`
                  : 'Enable courier delivery serviceability for unassigned destination'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 1-by-1 Submission Progress Banner */}
        {submitting && submissionProgress.total > 1 && (
          <div className="px-6 py-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-900/60 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-amber-600" />
                <span>
                  Adding pincode {submissionProgress.current} of {submissionProgress.total}:{' '}
                  <span className="font-mono">{submissionProgress.currentPin}</span>
                </span>
              </span>
              <span className="font-mono text-[11px]">
                {Math.round((submissionProgress.current / submissionProgress.total) * 100)}%
              </span>
            </div>
            <div className="w-full bg-amber-200/60 dark:bg-amber-900/60 h-2 rounded-full overflow-hidden">
              <div
                className="bg-amber-500 h-full transition-all duration-300"
                style={{
                  width: `${(submissionProgress.current / submissionProgress.total) * 100}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Courier Service Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Courier Service <span className="text-red-500">*</span>
            </label>
            {loadingServices ? (
              <div className="flex items-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-400">
                <Loader2 size={14} className="animate-spin text-amber-500" />
                <span>Loading available couriers and services...</span>
              </div>
            ) : (
              <select
                value={courierServiceId}
                onChange={(e) => setCourierServiceId(e.target.value)}
                disabled={submitting}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                required
              >
                <option value="">-- Select Courier Service --</option>
                {groupedServices.map(({ courier, services: sList }) => (
                  <optgroup
                    key={courier.id}
                    label={`${courier.courierName} (${courier.courierCode})`}
                  >
                    {sList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.serviceName} ({s.serviceCode} - {s.serviceType})
                      </option>
                    ))}
                  </optgroup>
                ))}

                {ungroupedServices.length > 0 && (
                  <optgroup label="Other Courier Services">
                    {ungroupedServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.serviceName} ({s.serviceCode} - {s.serviceType})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            )}
            <p className="text-[10px] text-slate-400 mt-1">
              Select which courier service will handle delivery to {isBulkMode ? 'these pincodes' : 'this pincode'}
            </p>
          </div>

          {/* Pincode(s) Display / Input */}
          {isBulkMode ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Selected Pincodes ({pincodesList.length}) <span className="text-red-500">*</span>
                </label>
                <span className="text-[10px] text-slate-400">
                  Will be submitted 1-by-1
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 p-2.5 max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 scrollbar-thin">
                {pincodesList.map((pin, pIdx) => (
                  <span
                    key={`pin-${pin}-${pIdx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs"
                  >
                    <MapPin size={11} className="text-amber-500 flex-shrink-0" />
                    <span>{pin}</span>
                    {!submitting && (
                      <button
                        type="button"
                        onClick={() => handleRemovePincode(pin)}
                        className="text-slate-400 hover:text-red-500 transition-colors ml-0.5"
                        title="Remove pincode from batch"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Pincode (6-Digit Indian PIN) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  maxLength={6}
                  value={singlePinInput}
                  onChange={(e) => setSinglePinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 136128"
                  disabled={submitting}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                  required
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-mono">
                  {singlePinInput.length}/6
                </span>
              </div>
            </div>
          )}

          {/* Expected Delivery Days */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Expected Delivery Days <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={expectedDeliveryDays}
              onChange={(e) => setExpectedDeliveryDays(e.target.value)}
              placeholder="3"
              disabled={submitting}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
              required
            />
          </div>

          {/* Operational Toggles */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Payment & Availability Flags
            </h4>

            {/* COD Available */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">COD Available</p>
                <p className="text-[10px] text-slate-500">Allow Cash-on-Delivery payment</p>
              </div>
              <button
                type="button"
                onClick={() => setCodAvailable(!codAvailable)}
                disabled={submitting}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                  codAvailable ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    codAvailable ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Prepaid Available */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Prepaid Available</p>
                <p className="text-[10px] text-slate-500">Allow Prepaid online payment shipments</p>
              </div>
              <button
                type="button"
                onClick={() => setPrepaidAvailable(!prepaidAvailable)}
                disabled={submitting}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                  prepaidAvailable ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    prepaidAvailable ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Active Status */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Active Status</p>
                <p className="text-[10px] text-slate-500">Enable immediate serviceability routing</p>
              </div>
              <button
                type="button"
                onClick={() => setActive(!active)}
                disabled={submitting}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                  active ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    active ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Form Action Buttons */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingServices || (isBulkMode && pincodesList.length === 0)}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 shadow-md transition-all hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>
                    Submitting {submissionProgress.current}/{submissionProgress.total}...
                  </span>
                </>
              ) : (
                <span>
                  {isBulkMode
                    ? `Submit ${pincodesList.length} Pincodes (1-by-1)`
                    : 'Add Serviceable Pincode'}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
