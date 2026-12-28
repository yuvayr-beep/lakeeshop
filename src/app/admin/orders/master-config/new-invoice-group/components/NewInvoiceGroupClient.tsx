'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Download,
  Upload,
  RefreshCw,
  Search,
  Loader2,
  Layers,
  Building2,
  Truck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  X,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InvoiceGroup,
  InvoiceGroupDetail,
  ClientItem,
  ClientProgram,
  CourierMasterOption,
  CourierServiceItem,
} from '@/types/invoiceGroup';
import { invoiceGroupService } from '@/services/invoiceGroup.service';
import InvoiceGroupUploadModal from '../../invoice-group/components/InvoiceGroupUploadModal';
import GroupHeaderModal from './GroupHeaderModal';
import SearchableSelect, { SearchableSelectOption } from './SearchableSelect';

export default function NewInvoiceGroupClient() {
  // Master Datasets
  const [groups, setGroups] = useState<InvoiceGroup[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [couriers, setCouriers] = useState<CourierMasterOption[]>([]);
  const [courierServices, setCourierServices] = useState<CourierServiceItem[]>([]);
  const [loadingMaster, setLoadingMaster] = useState<boolean>(true);

  // Selected Group State
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  // Group Header Create / Edit / Delete / Bulk Upload States
  const [groupModalOpen, setGroupModalOpen] = useState<boolean>(false);
  const [editingGroup, setEditingGroup] = useState<InvoiceGroup | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [deleteGroupModalOpen, setDeleteGroupModalOpen] = useState<boolean>(false);
  const [deletingGroup, setDeletingGroup] = useState<boolean>(false);

  // Add Group Detail Form States
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [selectedCourierId, setSelectedCourierId] = useState<string>('');
  const [shipMode, setShipMode] = useState<'DP' | 'SURFACE' | ''>('');
  const [addingDetail, setAddingDetail] = useState<boolean>(false);
  const [addDetailError, setAddDetailError] = useState<string>('');

  // Conditional Program Loading Cache (by clientId)
  const [loadingPrograms, setLoadingPrograms] = useState<boolean>(false);
  const [separatePrograms, setSeparatePrograms] = useState<ClientProgram[]>([]);
  const clientProgramsCacheRef = useRef<Record<number, ClientProgram[]>>({});

  // Details Table Search & Delete States
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [detailToDelete, setDetailToDelete] = useState<InvoiceGroupDetail | null>(null);
  const [deletingDetail, setDeletingDetail] = useState<boolean>(false);

  // Sync URL query param (?id=) without requiring Next Suspense boundary
  const updateUrlGroupId = useCallback((groupIdStr: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (groupIdStr) {
      url.searchParams.set('id', groupIdStr);
    } else {
      url.searchParams.delete('id');
    }
    window.history.replaceState({}, '', url.toString());
  }, []);

  // Sort groups by sequenceNo ASC, then groupName ASC
  const sortGroups = useCallback((list: InvoiceGroup[]) => {
    return [...list].sort((a, b) => {
      const seqDiff = (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0);
      if (seqDiff !== 0) return seqDiff;
      return (a.groupName || '').localeCompare(b.groupName || '', undefined, {
        sensitivity: 'base',
      });
    });
  }, []);

  // Load initial groups, clients, and active couriers
  const fetchAllData = useCallback(
    async (preserveGroupId?: string) => {
      setLoadingMaster(true);
      try {
        const [groupsData, clientsData, couriersData, servicesData] = await Promise.all([
          invoiceGroupService.getInvoiceGroups(),
          invoiceGroupService.getClients(),
          invoiceGroupService.getCouriers(),
          invoiceGroupService.getCourierServices().catch(() => [] as CourierServiceItem[]),
        ]);

        const sortedGroups = sortGroups(Array.isArray(groupsData) ? groupsData : []);
        const sortedClients = [...(Array.isArray(clientsData) ? clientsData : [])].sort((a, b) =>
          (a.clientName || '').localeCompare(b.clientName || '', undefined, {
            sensitivity: 'base',
          })
        );
        const activeCouriers = (Array.isArray(couriersData) ? couriersData : [])
          .filter((c) => c.status !== false && c.status !== 0)
          .sort((a, b) =>
            (a.courierName || '').localeCompare(b.courierName || '', undefined, {
              sensitivity: 'base',
            })
          );

        setGroups(sortedGroups);
        setClients(sortedClients);
        setCouriers(activeCouriers);
        setCourierServices(Array.isArray(servicesData) ? servicesData : []);

        // Determine selected group (explicit arg > current URL param > current state)
        const urlId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('id') || ''
            : '';
        const targetId = preserveGroupId ?? (selectedGroupId || urlId);

        if (targetId && sortedGroups.some((g) => String(g.id) === String(targetId))) {
          setSelectedGroupId(String(targetId));
          updateUrlGroupId(String(targetId));
        } else if (preserveGroupId === '') {
          setSelectedGroupId('');
          updateUrlGroupId('');
        }
      } catch (err: any) {
        console.error('Failed to load New Invoice Group data:', err);
        toast.error(err?.message || 'Failed to load invoice groups master data.');
      } finally {
        setLoadingMaster(false);
      }
    },
    [sortGroups, selectedGroupId, updateUrlGroupId]
  );

  // Run initial fetch once on mount
  useEffect(() => {
    fetchAllData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Active selected group object
  const selectedGroup = useMemo(
    () => groups.find((g) => String(g.id) === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  // Fast lookups for fallback display names in table
  const clientMap = useMemo(() => {
    const map = new Map<number, ClientItem>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const courierMap = useMemo(() => {
    const map = new Map<number, CourierMasterOption>();
    couriers.forEach((c) => map.set(c.id, c));
    return map;
  }, [couriers]);

  const serviceMap = useMemo(() => {
    const map = new Map<number, CourierServiceItem>();
    courierServices.forEach((s) => map.set(s.id, s));
    return map;
  }, [courierServices]);

  // Shared display resolver for both legacy rules and new API rules
  const resolveDetailDisplay = useCallback(
    (detail: InvoiceGroupDetail) => {
      const clientName =
        detail.clientName ||
        clientMap.get(detail.clientId)?.clientName ||
        `Client #${detail.clientId}`;
      const programLabel = detail.programName
        ? detail.programName
        : detail.programId
          ? `Program #${detail.programId}`
          : 'Common / All';
      const fallbackService = detail.courierServiceId
        ? serviceMap.get(detail.courierServiceId)
        : undefined;
      const effectiveCourierId = detail.courierId ?? fallbackService?.courierId;
      const courierName =
        detail.courierName ||
        (effectiveCourierId ? courierMap.get(effectiveCourierId)?.courierName : '') ||
        fallbackService?.serviceName ||
        (effectiveCourierId ? `Courier #${effectiveCourierId}` : '-');
      const serviceCode = detail.courierServiceCode || fallbackService?.serviceCode || '';

      return {
        clientName,
        programLabel,
        hasSpecificProgram: Boolean(detail.programName || detail.programId),
        courierName,
        serviceCode,
      };
    },
    [clientMap, courierMap, serviceMap]
  );

  // Select Group handler
  const handleSelectGroup = (idStr: string) => {
    setSelectedGroupId(idStr);
    updateUrlGroupId(idStr);
    setTableSearchQuery('');
    setAddDetailError('');
  };

  // Fetch programs across all Business Units of selected client, filter to isSeparateInvoicePrint === true
  useEffect(() => {
    let isCancelled = false;

    const loadClientSeparatePrograms = async () => {
      setSelectedProgramId('');
      setAddDetailError('');

      if (!selectedClientId) {
        setSeparatePrograms([]);
        return;
      }

      const clientIdNum = Number(selectedClientId);
      const cached = clientProgramsCacheRef.current[clientIdNum];
      if (cached) {
        setSeparatePrograms(cached);
        return;
      }

      const clientObj = clients.find((c) => c.id === clientIdNum);
      const buIds = (clientObj?.businessUnits || [])
        .map((bu) => bu.id)
        .filter((id): id is number => typeof id === 'number' && id > 0);

      if (buIds.length === 0) {
        clientProgramsCacheRef.current[clientIdNum] = [];
        setSeparatePrograms([]);
        return;
      }

      setLoadingPrograms(true);
      try {
        const results = await Promise.allSettled(
          buIds.map((buId) => invoiceGroupService.getClientPrograms(buId))
        );

        const allPrograms: ClientProgram[] = [];
        const seenIds = new Set<number>();

        results.forEach((res) => {
          if (res.status === 'fulfilled' && Array.isArray(res.value)) {
            res.value.forEach((prog) => {
              if (prog && !seenIds.has(prog.id) && prog.isSeparateInvoicePrint === true) {
                seenIds.add(prog.id);
                allPrograms.push(prog);
              }
            });
          }
        });

        allPrograms.sort((a, b) =>
          (a.programName || '').localeCompare(b.programName || '', undefined, {
            sensitivity: 'base',
          })
        );

        clientProgramsCacheRef.current[clientIdNum] = allPrograms;
        if (!isCancelled) {
          setSeparatePrograms(allPrograms);
        }
      } catch (err) {
        console.warn('Failed to fetch client programs:', err);
        if (!isCancelled) {
          setSeparatePrograms([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadingPrograms(false);
        }
      }
    };

    loadClientSeparatePrograms();

    return () => {
      isCancelled = true;
    };
  }, [selectedClientId, clients]);

  // Dropdown Options
  const groupSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    return groups.map((g) => ({
      value: String(g.id),
      label: g.groupName,
      subLabel: g.remarks ? g.remarks : undefined,
      badge: `Seq #${g.sequenceNo ?? 0} · ${g.details?.length || 0}`,
    }));
  }, [groups]);

  const clientSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    return clients.map((c) => ({
      value: String(c.id),
      label: c.clientName,
      subLabel: c.clientCode ? `Code: ${c.clientCode}` : undefined,
      badge: `#${c.id}`,
    }));
  }, [clients]);

  const programSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const opts: SearchableSelectOption[] = [
      {
        value: '',
        label: 'Common / All (Non-Separate Orders)',
        subLabel: 'Sends programId: null',
      },
    ];
    separatePrograms.forEach((p) => {
      opts.push({
        value: String(p.id),
        label: p.programName || p.programCode,
        subLabel: p.programCode ? `Code: ${p.programCode}` : undefined,
        badge: 'Separate Print',
      });
    });
    return opts;
  }, [separatePrograms]);

  const courierSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    return couriers.map((c) => ({
      value: String(c.id),
      label: c.courierName,
      subLabel: c.courierCode ? `Code: ${c.courierCode}` : undefined,
      badge: `#${c.id}`,
    }));
  }, [couriers]);

  // Next default sequence number for new group creation
  const nextSequenceNo = useMemo(() => {
    if (groups.length === 0) return 0;
    const maxSeq = Math.max(...groups.map((g) => g.sequenceNo ?? 0));
    return maxSeq + 1;
  }, [groups]);

  // Handle Group Create / Edit Saved
  const handleGroupSaved = async (savedGroup: InvoiceGroup, isEdit: boolean) => {
    const targetId = savedGroup?.id ? String(savedGroup.id) : selectedGroupId;
    await fetchAllData(targetId);
    if (!isEdit && targetId) {
      setSelectedGroupId(targetId);
      updateUrlGroupId(targetId);
    }
  };

  // Handle Delete Selected Group
  const handleConfirmDeleteGroup = async () => {
    if (!selectedGroup) return;
    setDeletingGroup(true);
    try {
      await invoiceGroupService.deleteInvoiceGroup(selectedGroup.id);
      toast.success(`Invoice group "${selectedGroup.groupName}" deleted successfully.`);
      setDeleteGroupModalOpen(false);
      setSelectedGroupId('');
      updateUrlGroupId('');
      await fetchAllData('');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete invoice group.';
      toast.error(msg);
    } finally {
      setDeletingGroup(false);
    }
  };

  // Handle Download Template
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    const toastId = toast.loading('Downloading Invoice Group template...');
    try {
      const data = await invoiceGroupService.downloadTemplate();
      const blob = new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `invoice_group_template_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Invoice Group template downloaded.', { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download template.', { id: toastId });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Handle Add Detail Rule (POST /courier/invoice-group/{groupId}/details)
  const handleAddDetailRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) {
      toast.warning('Please select an Invoice Group first.');
      return;
    }
    if (!selectedClientId) {
      toast.warning('Please select a Client.');
      return;
    }
    if (!selectedCourierId) {
      toast.warning('Please select a Courier.');
      return;
    }
    if (!shipMode) {
      toast.warning('Please select a Shipping Mode (DP or SURFACE).');
      return;
    }

    setAddingDetail(true);
    setAddDetailError('');

    const hasSeparatePrograms = separatePrograms.length > 0;
    const payload = {
      clientId: Number(selectedClientId),
      programId: hasSeparatePrograms && selectedProgramId ? Number(selectedProgramId) : null,
      courierId: Number(selectedCourierId),
      shipMode,
    };

    try {
      const createdDetail = await invoiceGroupService.addInvoiceGroupDetail(
        selectedGroup.id,
        payload
      );

      // Update local state immediately with populated detail item, then refresh quietly
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== selectedGroup.id) return g;
          const nextDetail: InvoiceGroupDetail = {
            id: createdDetail.id,
            clientId: createdDetail.clientId ?? payload.clientId,
            clientName:
              createdDetail.clientName || clientMap.get(payload.clientId)?.clientName || '',
            programId: createdDetail.programId ?? 0,
            programName: createdDetail.programName ?? null,
            courierId: createdDetail.courierId ?? payload.courierId,
            courierName:
              createdDetail.courierName || courierMap.get(payload.courierId)?.courierName || '',
            courierServiceId: createdDetail.courierServiceId ?? 0,
            courierServiceCode: createdDetail.courierServiceCode ?? null,
            shipMode: createdDetail.shipMode || payload.shipMode,
          };
          return {
            ...g,
            details: [...(g.details || []), nextDetail],
          };
        })
      );

      toast.success('Group detail rule added successfully.');
      setSelectedClientId('');
      setSelectedProgramId('');
      setSelectedCourierId('');
      setShipMode('');
      setSeparatePrograms([]);
    } catch (err: any) {
      const backendMessage =
        err?.response?.data?.message || err?.message || 'Failed to add rule to invoice group.';
      setAddDetailError(backendMessage);
      toast.error(backendMessage, { duration: 5000 });
    } finally {
      setAddingDetail(false);
    }
  };

  // Handle Delete Detail Rule (DELETE /courier/invoice-group/{groupId}/details/{detailId})
  const handleConfirmDeleteDetail = async () => {
    if (!selectedGroup || !detailToDelete?.id) return;
    setDeletingDetail(true);
    try {
      await invoiceGroupService.deleteInvoiceGroupDetail(selectedGroup.id, detailToDelete.id);
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== selectedGroup.id) return g;
          return {
            ...g,
            details: (g.details || []).filter((d) => d.id !== detailToDelete.id),
          };
        })
      );
      toast.success('Invoice group detail deleted successfully.');
      setDetailToDelete(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete detail rule.';
      toast.error(msg);
    } finally {
      setDeletingDetail(false);
    }
  };

  // Filtered details for bottom table
  const filteredDetails = useMemo(() => {
    const details = selectedGroup?.details || [];
    const q = tableSearchQuery.trim().toLowerCase();
    if (!q) return details;

    return details.filter((d) => {
      const display = resolveDetailDisplay(d);
      const mode = (d.shipMode || '').toLowerCase();

      return (
        display.clientName.toLowerCase().includes(q) ||
        display.programLabel.toLowerCase().includes(q) ||
        display.courierName.toLowerCase().includes(q) ||
        mode.includes(q) ||
        display.serviceCode.toLowerCase().includes(q)
      );
    });
  }, [selectedGroup, tableSearchQuery, resolveDetailDisplay]);

  const showProgramField =
    Boolean(selectedClientId) && (loadingPrograms || separatePrograms.length > 0);

  return (
    <div className="space-y-5">
      {/* =================================================================== */}
      {/* TOP SECTION: MANAGE INVOICE GROUP (Select / Create / Edit / Delete / Bulk) */}
      {/* =================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Manage Invoice Group
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Select an existing group to view or add rules, or create a new group header
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {downloadingTemplate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              ) : (
                <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>Download Template</span>
            </button>

            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Bulk Upload</span>
            </button>

            <button
              type="button"
              onClick={() => fetchAllData()}
              disabled={loadingMaster}
              className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Refresh groups & master lists"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingMaster ? 'animate-spin text-blue-600' : ''}`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px] max-w-md space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Invoice Group Name ({groups.length})
            </label>
            <SearchableSelect
              options={groupSelectOptions}
              value={selectedGroupId}
              onChange={handleSelectGroup}
              placeholder="-- Select Invoice Group --"
              searchPlaceholder="Search group name or sequence..."
              loading={loadingMaster}
              preserveOrder={true}
              allowClear={true}
            />
          </div>

          <div className="flex items-center gap-2 pb-0.5">
            <button
              type="button"
              onClick={() => {
                setEditingGroup(null);
                setGroupModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              title="Create new Invoice Group"
            >
              <Plus className="h-4 w-4" />
              <span>New Group</span>
            </button>

            {selectedGroup && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingGroup(selectedGroup);
                    setGroupModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                  title="Edit group name, sequence, or remarks"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteGroupModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
                  title="Delete selected Invoice Group"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Selected Group Summary Strip */}
        {selectedGroup && (
          <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Selected:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {selectedGroup.groupName}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Sequence:</span>
              <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-100/80 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                #{selectedGroup.sequenceNo ?? 0}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Mapped Rules:</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {selectedGroup.details?.length || 0}
              </span>
            </div>
            {selectedGroup.remarks && (
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="text-slate-400">Remarks:</span>
                <span>{selectedGroup.remarks}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empty prompt if no group is selected */}
      {!selectedGroup && !loadingMaster && (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 mb-3">
            <Layers className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Select or Create an Invoice Group
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
            Pick a group from the dropdown above or click <strong>+ New Group</strong> to add
            client, separate-print program, courier, and shipping mode rules.
          </p>
        </div>
      )}

      {/* =================================================================== */}
      {/* MIDDLE SECTION: ADD GROUP DETAILS (Shown when a Group is selected) */}
      {/* =================================================================== */}
      {selectedGroup && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Plus className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Add Group Details
              </h3>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              <span>
                Active service code is auto-derived from Courier + Mode (External Courier #1
                exempted)
              </span>
            </div>
          </div>

          {addDetailError && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{addDetailError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAddDetailError('')}
                className="text-rose-500 hover:text-rose-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleAddDetailRule}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            {/* Client Dropdown */}
            <div className={`${showProgramField ? 'md:col-span-4' : 'md:col-span-5'} space-y-1.5`}>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Building2 className="h-3.5 w-3.5 text-purple-500" />
                <span>
                  Client <span className="text-rose-500">*</span>
                </span>
              </label>
              <SearchableSelect
                options={clientSelectOptions}
                value={selectedClientId}
                onChange={(val) => {
                  setSelectedClientId(val);
                  setAddDetailError('');
                }}
                placeholder="-- Select Client --"
                searchPlaceholder="Search client name or code..."
                allowClear={true}
              />
            </div>

            {/* Conditional Program Dropdown (only shown if client has isSeparateInvoicePrint === true programs) */}
            {showProgramField && (
              <div className="md:col-span-3 space-y-1.5 animate-in fade-in duration-150">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Program</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    Separate Print
                  </span>
                </label>
                <SearchableSelect
                  options={programSelectOptions}
                  value={selectedProgramId}
                  onChange={(val) => {
                    setSelectedProgramId(val);
                    setAddDetailError('');
                  }}
                  loading={loadingPrograms}
                  placeholder="Common / All (Non-Separate)"
                  searchPlaceholder="Search separate-print program..."
                  preserveOrder={true}
                />
              </div>
            )}

            {/* Courier Dropdown */}
            <div className={`${showProgramField ? 'md:col-span-3' : 'md:col-span-4'} space-y-1.5`}>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Truck className="h-3.5 w-3.5 text-blue-500" />
                <span>
                  Courier <span className="text-rose-500">*</span>
                </span>
              </label>
              <SearchableSelect
                options={courierSelectOptions}
                value={selectedCourierId}
                onChange={(val) => {
                  setSelectedCourierId(val);
                  setAddDetailError('');
                }}
                placeholder="-- Select Courier --"
                searchPlaceholder="Search courier name or code..."
                allowClear={true}
              />
            </div>

            {/* Shipping Mode Dropdown */}
            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Shipping Mode <span className="text-rose-500">*</span>
              </label>
              <select
                value={shipMode}
                onChange={(e) => {
                  setShipMode(e.target.value as 'DP' | 'SURFACE' | '');
                  setAddDetailError('');
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">-- Select --</option>
                <option value="DP">DP</option>
                <option value="SURFACE">SURFACE</option>
              </select>
            </div>

            {/* Submit (+) Button */}
            <div
              className={`${showProgramField ? 'md:col-span-12 flex justify-end' : 'md:col-span-1 flex justify-end'}`}
            >
              <button
                type="submit"
                disabled={addingDetail}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-500/20 disabled:opacity-50 cursor-pointer w-full md:w-auto"
                title="Add rule to selected Invoice Group"
              >
                {addingDetail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>{showProgramField ? 'Add Detail Rule' : 'Add'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* BOTTOM SECTION: GROUP DETAILS TABLE */}
      {/* =================================================================== */}
      {selectedGroup && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Group Rules — {selectedGroup.groupName}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {filteredDetails.length}
                {tableSearchQuery.trim() ? ` / ${selectedGroup.details?.length || 0}` : ''}
              </span>
            </div>

            <div className="relative min-w-[240px] sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={tableSearchQuery}
                onChange={(e) => setTableSearchQuery(e.target.value)}
                placeholder="Search client, program, courier, mode..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {tableSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTableSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredDetails.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20 py-12 text-center">
              <CheckCircle2 className="h-7 w-7 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tableSearchQuery.trim()
                  ? 'No mapped rules match your search.'
                  : 'No rules added to this Invoice Group yet.'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {tableSearchQuery.trim()
                  ? 'Clear the search filter to view all rules in this group.'
                  : 'Use the Add Group Details form above to assign client, courier, and shipping mode rules.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                    <th className="px-3 py-2.5 font-semibold uppercase text-center w-14">S.No</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Client</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Program</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Courier</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-center">Mode</th>
                    <th className="px-3 py-2.5 font-semibold uppercase">Service Code</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-center w-20">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {filteredDetails.map((detail, idx) => {
                    const display = resolveDetailDisplay(detail);
                    const isDp = (detail.shipMode || '').toUpperCase() === 'DP';

                    return (
                      <tr
                        key={detail.id || `${detail.clientId}-${detail.courierId}-${idx}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                          {display.clientName}
                        </td>
                        <td className="px-3 py-2.5">
                          {display.hasSpecificProgram ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/70 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              {display.programLabel}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              {display.programLabel}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                          {display.courierName}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase ${
                              isDp
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800'
                                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800'
                            }`}
                          >
                            {detail.shipMode || '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {display.serviceCode ? (
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                              {display.serviceCode}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => setDetailToDelete(detail)}
                            disabled={!detail.id}
                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors disabled:opacity-40 cursor-pointer"
                            title="Delete rule"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Group Header Modal */}
      <GroupHeaderModal
        isOpen={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        editingGroup={editingGroup}
        defaultSequenceNo={nextSequenceNo}
        onSaved={handleGroupSaved}
      />

      {/* Existing Bulk Upload Modal */}
      <InvoiceGroupUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onSuccess={() => fetchAllData()}
      />

      {/* Delete Group Confirmation Dialog */}
      {deleteGroupModalOpen && selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => !deletingGroup && setDeleteGroupModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Invoice Group?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Are you sure you want to delete{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {selectedGroup.groupName}
                  </strong>
                  ? This will deactivate the group and its mapped rules.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={deletingGroup}
                onClick={() => setDeleteGroupModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingGroup}
                onClick={handleConfirmDeleteGroup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {deletingGroup && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Group</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Detail Row Confirmation Dialog */}
      {detailToDelete && selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => !deletingDetail && setDetailToDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Group Detail Rule?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Remove{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {detailToDelete.clientName ||
                      clientMap.get(detailToDelete.clientId)?.clientName}
                  </strong>{' '}
                  ({detailToDelete.programName || 'Common / All'}) —{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {detailToDelete.courierName ||
                      (detailToDelete.courierId
                        ? courierMap.get(detailToDelete.courierId)?.courierName
                        : '')}{' '}
                    / {detailToDelete.shipMode}
                  </strong>{' '}
                  from <strong>{selectedGroup.groupName}</strong>?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={deletingDetail}
                onClick={() => setDetailToDelete(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingDetail}
                onClick={handleConfirmDeleteDetail}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {deletingDetail && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Rule</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
