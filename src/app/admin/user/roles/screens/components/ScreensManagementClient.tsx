'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Search, RefreshCw, Edit2, Trash2, ChevronDown, ChevronUp, GripVertical, FileSpreadsheet, Upload, CheckCircle2, AlertCircle, Layers, Shield, Layout, ArrowUp, ArrowDown, ArrowRightLeft, Folder, X, FileText, ListChecks, Sparkles, CheckSquare, Square } from 'lucide-react';
import AdminLayout from '@/app/admin/components/AdminLayout';
import Modal from '@/components/ui/Modal';
import Badge from '@/components/ui/Badge';
import axiosInstance from '@/lib/axios';
import { permissionService } from '@/services/permission.service';
import { APP_MODULE_CATALOG, ALL_APP_SCREENS, AppScreenDefinition, normalizeScreenPath } from '@/constants/screenCatalog';
import { ModuleDto, CreateModuleDto } from '@/types/permissions';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';

export interface ModuleCatalogItem {
  id?: number;
  code: string;
  name: string;
  description: string;
  icon?: string | null;
  sortOrder?: number;
  parentId?: number | null;
}

export interface ScreenItem {
  code: string;
  title: string;
  description: string;
  moduleCode: string;
  path: string;
  componentName: string;
  sortOrder: number;
  isPendingSync?: boolean;
}

const MODULE_OPTIONS = APP_MODULE_CATALOG;

const INITIAL_SCREENS: ScreenItem[] = ALL_APP_SCREENS;

const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (typeof raw === 'string') {
    const items: any[] = [];
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) {
        try {
          items.push(JSON.parse(trimmed));
        } catch (e) {
          console.error('Error parsing NDJSON line:', trimmed, e);
        }
      }
    });
    return items;
  }
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
  }
  return [];
};

export default function ScreensManagementClient() {
  const [screens, setScreens] = useState<ScreenItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  // Dynamic Modules List
  const [modules, setModules] = useState<ModuleCatalogItem[]>(
    MODULE_OPTIONS.map((m) => ({ ...m, parentId: null }))
  );
  const [serverScreens, setServerScreens] = useState<ScreenItem[]>([]);
  const [serverModuleCodes, setServerModuleCodes] = useState<string[]>([]);

  // Add / Edit Module Modal state
  const [addModuleModalOpen, setAddModuleModalOpen] = useState<boolean>(false);
  const [editingModule, setEditingModule] = useState<ModuleCatalogItem | null>(null);
  const [modCode, setModCode] = useState<string>('');
  const [modName, setModName] = useState<string>('');
  const [modDescription, setModDescription] = useState<string>('');
  const [modIcon, setModIcon] = useState<string>('');
  const [modSortOrder, setModSortOrder] = useState<number>(0);
  const [modParentId, setModParentId] = useState<string>('');
  const [creatingModule, setCreatingModule] = useState<boolean>(false);

  // Delete Module Modal state
  const [deleteModuleModalOpen, setDeleteModuleModalOpen] = useState<boolean>(false);
  const [moduleToDelete, setModuleToDelete] = useState<{ code: string; name: string } | null>(null);
  const [deletingModule, setDeletingModule] = useState<boolean>(false);

  // Bulk Move Module Screens Modal state
  const [moveModalOpen, setMoveModalOpen] = useState<boolean>(false);
  const [moveSourceModule, setMoveSourceModule] = useState<{ code: string; name: string } | null>(null);
  const [moveTargetModule, setMoveTargetModule] = useState<string>('');
  const [selectedScreenCodes, setSelectedScreenCodes] = useState<string[]>([]);
  const [moveModalCandidateCodes, setMoveModalCandidateCodes] = useState<string[]>([]);
  const [moveModalCheckedCodes, setMoveModalCheckedCodes] = useState<string[]>([]);
  const [moveModalSearch, setMoveModalSearch] = useState<string>('');
  const [movingScreens, setMovingScreens] = useState<boolean>(false);
  const [moveProgress, setMoveProgress] = useState<{
    completed: number;
    total: number;
    movedCount: number;
    failed: Array<{ code: string; reason: string }>;
  } | null>(null);

  // Accordion open/close state map per moduleCode (Default: All collapsed)
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});

  // Fetch Modules List (GET /users/modules)
  const fetchModules = useCallback(async () => {
    try {
      const apiModules = await permissionService.getModules();
      if (apiModules && apiModules.length > 0) {
        const remoteCodes: string[] = [];
        const mergedMap = new Map<string, ModuleCatalogItem>();
        MODULE_OPTIONS.forEach((m) =>
          mergedMap.set(m.code, { ...m, parentId: null })
        );
        apiModules.forEach((m: ModuleDto) => {
          if (m && m.code) {
            const normCode = String(m.code).trim().toUpperCase();
            remoteCodes.push(normCode);
            mergedMap.set(normCode, {
              id: m.id !== undefined && m.id !== null ? Number(m.id) : undefined,
              code: normCode,
              name: m.module || m.name || normCode,
              description: m.description || 'System Module',
              icon: m.icon ?? '',
              sortOrder: m.sortOrder !== undefined && m.sortOrder !== null ? Number(m.sortOrder) : 0,
              parentId: m.parentId !== undefined && m.parentId !== null ? Number(m.parentId) : null,
            });
          }
        });
        setServerModuleCodes(Array.from(new Set(remoteCodes)));
        setModules(Array.from(mergedMap.values()));
      } else {
        setServerModuleCodes([]);
        setModules(MODULE_OPTIONS.map((m) => ({ ...m, parentId: null })));
      }
    } catch (err) {
      console.warn('Failed to fetch modules list:', err);
      setServerModuleCodes([]);
      setModules(MODULE_OPTIONS.map((m) => ({ ...m, parentId: null })));
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  // Modal States
  const [screenModalOpen, setScreenModalOpen] = useState<boolean>(false);
  const [editingScreen, setEditingScreen] = useState<ScreenItem | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Form Fields
  const [formCode, setFormCode] = useState<string>('');
  const [formTitle, setFormTitle] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formModuleCode, setFormModuleCode] = useState<string>('DASH');
  const [formPath, setFormPath] = useState<string>('');
  const [formComponentName, setFormComponentName] = useState<string>('');
  const [formSortOrder, setFormSortOrder] = useState<number>(1);

  // Delete Confirmation Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [screenToDelete, setScreenToDelete] = useState<ScreenItem | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Excel Upload Modal
  const [uploadModalOpen, setUploadModalOpen] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadCompleted, setUploadCompleted] = useState<boolean>(false);
  const [uploadLogs, setUploadLogs] = useState<{ code: string; status: 'pending' | 'success' | 'error'; message: string }[]>([]);

  // Drag and Drop State
  const [draggedItem, setDraggedItem] = useState<{ moduleCode: string; index: number } | null>(null);

  const buildMergedMenuList = useCallback((apiList: ScreenItem[]): ScreenItem[] => {
    const normalizedApi = apiList.map((s) => ({ ...s, isPendingSync: false }));
    const existingCodes = new Set(
      normalizedApi.map((s) => s.code?.trim().toUpperCase()).filter(Boolean)
    );
    const existingPaths = new Set(
      normalizedApi.map((s) => normalizeScreenPath(s.path)).filter(Boolean)
    );
    const maxOrderByMod: Record<string, number> = {};
    for (const s of normalizedApi) {
      const mod = (s.moduleCode || '').toUpperCase();
      maxOrderByMod[mod] = Math.max(maxOrderByMod[mod] || 0, Number(s.sortOrder) || 0);
    }

    const pendingMenuItems: ScreenItem[] = [];
    for (const menuScr of INITIAL_SCREENS) {
      const code = menuScr.code.trim().toUpperCase();
      const normPath = normalizeScreenPath(menuScr.path);
      if (existingCodes.has(code) || (normPath && existingPaths.has(normPath))) {
        continue;
      }
      const mod = menuScr.moduleCode.toUpperCase();
      const nextSort = (maxOrderByMod[mod] || 0) + 1;
      maxOrderByMod[mod] = nextSort;
      pendingMenuItems.push({
        ...menuScr,
        code,
        sortOrder: nextSort,
        isPendingSync: true,
      });
    }
    return [...normalizedApi, ...pendingMenuItems];
  }, []);

  // Fetch Screens List & merge all menu screens into their respective modules
  const fetchScreens = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axiosInstance.get<string>('/users/screen', {
        headers: { Accept: 'application/x-ndjson' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed: ScreenItem[] = parseNdjson(response.data);
      if (parsed && parsed.length > 0) {
        setServerScreens(parsed);
        setScreens(buildMergedMenuList(parsed));
      } else {
        setServerScreens([]);
        setScreens(INITIAL_SCREENS.map((s) => ({ ...s, isPendingSync: true })));
      }
    } catch (err) {
      console.error('Failed to fetch screens:', err);
      setServerScreens([]);
      setScreens(INITIAL_SCREENS.map((s) => ({ ...s, isPendingSync: true })));
    } finally {
      setLoading(false);
    }
  }, [buildMergedMenuList]);

  useEffect(() => {
    fetchScreens();
  }, [fetchScreens]);

  const toggleAccordion = (modCode: string) => {
    setOpenAccordions((prev) => ({
      ...prev,
      [modCode]: !prev[modCode],
    }));
  };

  const expandAll = () => {
    const newState: Record<string, boolean> = {};
    modules.forEach((m) => {
      newState[m.code] = true;
    });
    setOpenAccordions(newState);
  };

  const collapseAll = () => {
    const newState: Record<string, boolean> = {};
    modules.forEach((m) => {
      newState[m.code] = false;
    });
    setOpenAccordions(newState);
  };

  // Filtered Screens (moduleFilter is applied hierarchically in renderModuleCard)
  const filteredScreens = useMemo(() => {
    return screens.filter((scr) => {
      const q = searchQuery.toLowerCase();
      return (
        searchQuery === '' ||
        (scr.title || '').toLowerCase().includes(q) ||
        (scr.code || '').toLowerCase().includes(q) ||
        (scr.moduleCode || '').toLowerCase().includes(q) ||
        (scr.path || '').toLowerCase().includes(q)
      );
    });
  }, [screens, searchQuery]);

  // Grouped screens by module code sorted by sortOrder
  const groupedScreens = useMemo(() => {
    const map: Record<string, ScreenItem[]> = {};
    modules.forEach((mod) => {
      map[mod.code] = [];
    });

    filteredScreens.forEach((scr) => {
      if (!map[scr.moduleCode]) {
        map[scr.moduleCode] = [];
      }
      map[scr.moduleCode].push(scr);
    });

    // Sort screens within each module by sortOrder
    Object.keys(map).forEach((modCode) => {
      map[modCode].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    });

    return map;
  }, [filteredScreens, modules]);

  // Module hierarchy maps (parentId -> child sub-modules)
  const { moduleById, subModulesByParentId, topLevelModules } = useMemo(() => {
    const byId = new Map<number, ModuleCatalogItem>();
    modules.forEach((m) => {
      if (m.id !== undefined && m.id !== null) {
        byId.set(m.id, m);
      }
    });

    const childrenMap: Record<number, ModuleCatalogItem[]> = {};
    const roots: ModuleCatalogItem[] = [];

    modules.forEach((m) => {
      if (m.parentId !== undefined && m.parentId !== null && byId.has(m.parentId) && m.parentId !== m.id) {
        if (!childrenMap[m.parentId]) childrenMap[m.parentId] = [];
        childrenMap[m.parentId].push(m);
      } else {
        roots.push(m);
      }
    });

    Object.keys(childrenMap).forEach((pid) => {
      childrenMap[Number(pid)].sort(
        (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || a.name.localeCompare(b.name)
      );
    });

    return { moduleById: byId, subModulesByParentId: childrenMap, topLevelModules: roots };
  }, [modules]);

  const getModuleOptionLabel = useCallback(
    (m: ModuleCatalogItem) => {
      if (m.parentId !== undefined && m.parentId !== null && moduleById.has(m.parentId)) {
        const parent = moduleById.get(m.parentId)!;
        return `${parent.name} › ${m.name} (${m.code})`;
      }
      return `${m.name} (${m.code})`;
    },
    [moduleById]
  );

  // Exclude self and descendants when selecting parent module during edit
  const excludedParentIdsForEdit = useMemo(() => {
    const excluded = new Set<number>();
    if (!editingModule || editingModule.id === undefined || editingModule.id === null) {
      return excluded;
    }
    const queue: number[] = [editingModule.id];
    while (queue.length > 0) {
      const currId = queue.shift()!;
      if (excluded.has(currId)) continue;
      excluded.add(currId);
      const kids = subModulesByParentId[currId] || [];
      kids.forEach((k) => {
        if (k.id !== undefined && k.id !== null) queue.push(k.id);
      });
    }
    return excluded;
  }, [editingModule, subModulesByParentId]);

  const handleOpenAddModuleModal = (presetParentId?: number | null) => {
    setEditingModule(null);
    setModCode('');
    setModName('');
    setModDescription('');
    setModIcon('');
    setModSortOrder(0);
    setModParentId(presetParentId !== undefined && presetParentId !== null ? String(presetParentId) : '');
    setAddModuleModalOpen(true);
  };

  const handleOpenEditModuleModal = (mod: ModuleCatalogItem) => {
    setEditingModule(mod);
    setModCode(mod.code);
    setModName(mod.name || '');
    setModDescription(mod.description || '');
    setModIcon(mod.icon || '');
    setModSortOrder(Number(mod.sortOrder ?? 0));
    setModParentId(mod.parentId !== undefined && mod.parentId !== null ? String(mod.parentId) : '');
    setAddModuleModalOpen(true);
  };

  // Create or Update Module Handler
  const handleCreateModuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modCode.trim() || !modName.trim()) {
      toast.error('Module Code and Module Name are required');
      return;
    }

    setCreatingModule(true);
    const isEdit = !!editingModule;
    const toastId = toast.loading(isEdit ? 'Updating module...' : 'Creating module...');

    const payload: CreateModuleDto = {
      code: modCode.trim().toUpperCase(),
      module: modName.trim(),
      description: modDescription.trim(),
      icon: modIcon.trim(),
      sortOrder: Number(modSortOrder) || 0,
      ...(modParentId ? { parentId: Number(modParentId) } : {}),
    };

    try {
      const saved = isEdit
        ? await permissionService.updateModule(editingModule.code, payload, editingModule.id)
        : await permissionService.createModule(payload);

      toast.success(isEdit ? 'Module updated successfully!' : 'Module created successfully!', {
        id: toastId,
      });

      const resolvedParentId = modParentId ? Number(modParentId) : null;
      setModules((prev) => {
        const updatedEntry: ModuleCatalogItem = {
          id: saved?.id ?? editingModule?.id,
          code: payload.code,
          name: payload.module,
          description: payload.description || 'System Module',
          icon: payload.icon ?? '',
          sortOrder: payload.sortOrder ?? 0,
          parentId: saved?.parentId !== undefined ? saved.parentId : resolvedParentId,
        };
        const exists = prev.some((m) => m.code === payload.code);
        if (exists) {
          return prev.map((m) => (m.code === payload.code ? updatedEntry : m));
        }
        return [...prev, updatedEntry];
      });

      setAddModuleModalOpen(false);
      setEditingModule(null);
      setModCode('');
      setModName('');
      setModDescription('');
      setModIcon('');
      setModSortOrder(0);
      setModParentId('');
      fetchModules();
    } catch (err: any) {
      console.error('Error saving module:', err);
      const errMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        (isEdit ? 'Failed to update module' : 'Failed to create module');
      if (err?.response) {
        toast.error(errMsg, { id: toastId });
      } else {
        const resolvedParentId = modParentId ? Number(modParentId) : null;
        setModules((prev) => {
          const updatedEntry: ModuleCatalogItem = {
            id: editingModule?.id,
            code: payload.code,
            name: payload.module,
            description: payload.description || 'System Module',
            icon: payload.icon ?? '',
            sortOrder: payload.sortOrder ?? 0,
            parentId: resolvedParentId,
          };
          const exists = prev.some((m) => m.code === payload.code);
          if (exists) {
            return prev.map((m) => (m.code === payload.code ? updatedEntry : m));
          }
          return [...prev, updatedEntry];
        });
        toast.success(isEdit ? 'Module updated locally!' : 'Module created locally!', { id: toastId });
        setAddModuleModalOpen(false);
        setEditingModule(null);
        setModCode('');
        setModName('');
        setModDescription('');
        setModIcon('');
        setModSortOrder(0);
        setModParentId('');
      }
    } finally {
      setCreatingModule(false);
    }
  };

  // Delete Module Handler
  const handleDeleteModuleConfirm = async () => {
    if (!moduleToDelete) return;
    setDeletingModule(true);
    const toastId = toast.loading(`Deleting module ${moduleToDelete.code}...`);

    try {
      await permissionService.deleteModule(moduleToDelete.code);
      toast.success(`Module ${moduleToDelete.code} deleted successfully!`, { id: toastId });
      setModules((prev) => prev.filter((m) => m.code !== moduleToDelete.code));
    } catch (err: any) {
      console.error('Error deleting module:', err);
      setModules((prev) => prev.filter((m) => m.code !== moduleToDelete.code));
      toast.success(`Module ${moduleToDelete.code} removed locally!`, { id: toastId });
    } finally {
      setDeletingModule(false);
      setDeleteModuleModalOpen(false);
      setModuleToDelete(null);
    }
  };

  const handleToggleSelectScreen = (code: string) => {
    setSelectedScreenCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleToggleSelectModuleScreens = (list: ScreenItem[]) => {
    const listCodes = list.map((s) => s.code);
    const allChecked = listCodes.length > 0 && listCodes.every((c) => selectedScreenCodes.includes(c));
    if (allChecked) {
      setSelectedScreenCodes((prev) => prev.filter((c) => !listCodes.includes(c)));
    } else {
      setSelectedScreenCodes((prev) => Array.from(new Set([...prev, ...listCodes])));
    }
  };

  // Open Bulk Move Screens Modal for a Module (uses selected screens in that module if any, otherwise all)
  const handleOpenMoveModuleModal = (modCode: string, modName: string) => {
    const moduleScreens = screens
      .filter((s) => s.moduleCode === modCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const moduleCodes = moduleScreens.map((s) => s.code);
    const preselectedInMod = moduleCodes.filter((c) => selectedScreenCodes.includes(c));
    const otherModules = modules.filter((m) => m.code !== modCode);

    setMoveSourceModule({ code: modCode, name: modName });
    setMoveTargetModule(otherModules[0]?.code || '');
    setMoveModalCandidateCodes(moduleCodes);
    setMoveModalCheckedCodes(preselectedInMod.length > 0 ? preselectedInMod : moduleCodes);
    setMoveModalSearch('');
    setMoveProgress(null);
    setMoveModalOpen(true);
  };

  // Open Bulk Move Screens Modal for Multi-Selected Screens across modules
  const handleOpenMoveSelectedModal = () => {
    if (selectedScreenCodes.length === 0) return;
    const selectedItems = screens
      .filter((s) => selectedScreenCodes.includes(s.code))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const sourceModCodes = Array.from(new Set(selectedItems.map((s) => s.moduleCode)));
    const singleSourceCode = sourceModCodes.length === 1 ? sourceModCodes[0] : null;
    const singleSourceMod = singleSourceCode
      ? modules.find((m) => m.code === singleSourceCode)
      : null;
    const defaultTarget =
      modules.find((m) => m.code !== singleSourceCode)?.code || modules[0]?.code || '';

    setMoveSourceModule(
      singleSourceMod
        ? { code: singleSourceMod.code, name: singleSourceMod.name }
        : singleSourceCode
          ? { code: singleSourceCode, name: singleSourceCode }
          : null
    );
    setMoveTargetModule(defaultTarget);
    setMoveModalCandidateCodes(selectedItems.map((s) => s.code));
    setMoveModalCheckedCodes(selectedItems.map((s) => s.code));
    setMoveModalSearch('');
    setMoveProgress(null);
    setMoveModalOpen(true);
  };

  // Execute Bulk Move of checked screens in Modal to Target Module
  const handleConfirmMoveModuleScreens = async () => {
    if (!moveTargetModule) {
      toast.error('Please select a valid target module');
      return;
    }

    const checkedSet = new Set(moveModalCheckedCodes);
    const sourceList = screens
      .filter((s) => checkedSet.has(s.code) && s.moduleCode !== moveTargetModule)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    if (sourceList.length === 0) {
      toast.error(
        moveModalCheckedCodes.length === 0
          ? 'Please select at least one screen to move'
          : `Selected screen(s) are already in ${moveTargetModule}`
      );
      return;
    }

    setMovingScreens(true);
    let nextSortOrder = screens
      .filter((s) => s.moduleCode === moveTargetModule)
      .reduce((max, s) => Math.max(max, Number(s.sortOrder) || 0), 0);

    let movedCount = 0;
    let completed = 0;
    const movedCodes: string[] = [];
    const failed: Array<{ code: string; reason: string }> = [];
    setMoveProgress({ completed: 0, total: sourceList.length, movedCount: 0, failed: [] });

    for (const scr of sourceList) {
      nextSortOrder += 1;
      const payload: ScreenItem = {
        code: scr.code,
        title: scr.title,
        description: scr.description || '',
        moduleCode: moveTargetModule,
        path: scr.path || '',
        componentName: scr.componentName || '',
        sortOrder: nextSortOrder,
      };

      try {
        if (scr.isPendingSync) {
          await axiosInstance.post('/users/screen', payload);
        } else {
          await axiosInstance.put(`/users/screen/${encodeURIComponent(scr.code)}`, payload);
        }
        movedCount += 1;
        movedCodes.push(scr.code);
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to update screen';
        failed.push({ code: scr.code, reason: msg });
      }

      completed += 1;
      setMoveProgress({
        completed,
        total: sourceList.length,
        movedCount,
        failed: [...failed],
      });
    }

    await fetchScreens();
    setMovingScreens(false);

    if (movedCodes.length > 0) {
      const movedSet = new Set(movedCodes);
      setSelectedScreenCodes((prev) => prev.filter((c) => !movedSet.has(c)));
    }

    if (failed.length === 0) {
      toast.success(`Moved ${movedCount} screen(s) to ${moveTargetModule}`);
      setMoveModalOpen(false);
    } else {
      toast.warning(`Moved ${movedCount} screen(s), ${failed.length} failed`);
    }
  };

  // Open Create Modal
  // Missing Screens Audit & Sync state
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [selectedMissingCodes, setSelectedMissingCodes] = useState<string[]>([]);
  const [syncModuleFilter, setSyncModuleFilter] = useState<string>('ALL');
  const [syncSearch, setSyncSearch] = useState<string>('');
  const [syncingMissing, setSyncingMissing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{
    completed: number;
    total: number;
    createdModules: number;
    createdScreens: number;
    failed: Array<{ code: string; reason: string }>;
  } | null>(null);

  const missingModules = useMemo(() => {
    const existingCodes = new Set(serverModuleCodes.map((c) => c.trim().toUpperCase()));
    return APP_MODULE_CATALOG.filter((m) => !existingCodes.has(m.code.toUpperCase()));
  }, [serverModuleCodes]);

  const missingScreens = useMemo(() => {
    const existingCodes = new Set(serverScreens.map((s) => s.code?.trim().toUpperCase()).filter(Boolean));
    const existingPaths = new Set(serverScreens.map((s) => normalizeScreenPath(s.path)).filter(Boolean));
    return ALL_APP_SCREENS.filter((catalogScreen) => {
      const code = catalogScreen.code.trim().toUpperCase();
      const normPath = normalizeScreenPath(catalogScreen.path);
      return !existingCodes.has(code) && !(normPath && existingPaths.has(normPath));
    });
  }, [serverScreens]);

  const handleSaveSinglePendingScreen = async (screen: ScreenItem) => {
    const toastId = toast.loading(`Adding ${screen.code} to server...`);
    try {
      const modUpper = screen.moduleCode.trim().toUpperCase();
      if (!serverModuleCodes.includes(modUpper)) {
        const modDef = APP_MODULE_CATALOG.find((m) => m.code.toUpperCase() === modUpper);
        if (modDef) {
          try {
            await permissionService.createModule({
              code: modDef.code,
              module: modDef.name,
              description: modDef.description,
              icon: modDef.icon,
              sortOrder: modDef.sortOrder,
            });
          } catch {
            // Module may already exist on server
          }
        }
      }
      await axiosInstance.post('/users/screen', {
        code: screen.code,
        title: screen.title,
        description: screen.description,
        moduleCode: screen.moduleCode,
        path: screen.path,
        componentName: screen.componentName,
        sortOrder: screen.sortOrder,
      });
      toast.success(`Added ${screen.title} (${screen.code})`, { id: toastId });
      await Promise.all([fetchModules(), fetchScreens()]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save screen to server';
      toast.error(msg, { id: toastId });
    }
  };

  const missingModuleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of missingScreens) {
      counts[s.moduleCode] = (counts[s.moduleCode] || 0) + 1;
    }
    return counts;
  }, [missingScreens]);

  const filteredMissingScreens = useMemo(() => {
    const q = syncSearch.trim().toLowerCase();
    return missingScreens.filter((s) => {
      const matchesMod = syncModuleFilter === 'ALL' || s.moduleCode === syncModuleFilter;
      if (!matchesMod) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.path.toLowerCase().includes(q) ||
        s.moduleCode.toLowerCase().includes(q)
      );
    });
  }, [missingScreens, syncModuleFilter, syncSearch]);

  const handleOpenSyncModal = () => {
    setSelectedMissingCodes(missingScreens.map((s) => s.code));
    setSyncModuleFilter('ALL');
    setSyncSearch('');
    setSyncProgress(null);
    setSyncModalOpen(true);
  };

  const handleToggleMissingCode = (code: string) => {
    setSelectedMissingCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSelectAllFilteredMissing = () => {
    const filteredCodes = filteredMissingScreens.map((s) => s.code);
    const allSelected =
      filteredCodes.length > 0 && filteredCodes.every((c) => selectedMissingCodes.includes(c));
    if (allSelected) {
      setSelectedMissingCodes((prev) => prev.filter((c) => !filteredCodes.includes(c)));
    } else {
      setSelectedMissingCodes((prev) => Array.from(new Set([...prev, ...filteredCodes])));
    }
  };

  const handleSyncSelectedMissing = async () => {
    const targets = missingScreens.filter((s) => selectedMissingCodes.includes(s.code));
    if (targets.length === 0 && missingModules.length === 0) return;

    setSyncingMissing(true);
    let createdModules = 0;
    let createdScreens = 0;
    const failed: Array<{ code: string; reason: string }> = [];

    const existingModuleCodes = new Set(serverModuleCodes.map((c) => c.trim().toUpperCase()));
    const neededModuleCodes = new Set([
      ...missingModules.map((m) => m.code.toUpperCase()),
      ...targets.map((s) => s.moduleCode.toUpperCase()),
    ]);
    const modulesToCreate = APP_MODULE_CATALOG.filter(
      (m) => neededModuleCodes.has(m.code.toUpperCase()) && !existingModuleCodes.has(m.code.toUpperCase())
    );

    const totalSteps = modulesToCreate.length + targets.length;
    let completed = 0;
    setSyncProgress({ completed: 0, total: totalSteps, createdModules: 0, createdScreens: 0, failed: [] });

    for (const mod of modulesToCreate) {
      try {
        await permissionService.createModule({
          code: mod.code,
          module: mod.name,
          description: mod.description,
          icon: mod.icon,
          sortOrder: mod.sortOrder,
        });
        createdModules += 1;
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to create module';
        if (!String(msg).toLowerCase().includes('already exists') && err?.response?.status !== 409) {
          failed.push({ code: `MODULE:${mod.code}`, reason: msg });
        }
      }
      completed += 1;
      setSyncProgress({ completed, total: totalSteps, createdModules, createdScreens, failed: [...failed] });
    }

    for (const screen of targets) {
      try {
        await axiosInstance.post('/users/screen', {
          code: screen.code,
          title: screen.title,
          description: screen.description,
          moduleCode: screen.moduleCode,
          path: screen.path,
          componentName: screen.componentName,
          sortOrder: screen.sortOrder,
        });
        createdScreens += 1;
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to create screen';
        if (String(msg).toLowerCase().includes('already exists') || err?.response?.status === 409) {
          createdScreens += 1;
        } else {
          failed.push({ code: screen.code, reason: msg });
        }
      }
      completed += 1;
      setSyncProgress({ completed, total: totalSteps, createdModules, createdScreens, failed: [...failed] });
    }

    await Promise.all([fetchModules(), fetchScreens()]);
    setSelectedMissingCodes([]);
    setSyncingMissing(false);
  };

  const handleOpenCreateModal = (presetModuleCode?: string) => {
    setEditingScreen(null);
    setFormCode('');
    setFormTitle('');
    setFormDescription('');
    const targetModule = presetModuleCode || (moduleFilter !== 'ALL' ? moduleFilter : 'DASH');
    setFormModuleCode(targetModule);
    setFormPath('/admin/');
    setFormComponentName('');
    
    // Auto calculate next sort order for target module
    const currentModuleItems = screens.filter((s) => s.moduleCode === targetModule);
    const nextOrder = currentModuleItems.length > 0 ? Math.max(...currentModuleItems.map((s) => s.sortOrder || 0)) + 1 : 1;
    setFormSortOrder(nextOrder);

    setScreenModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (screen: ScreenItem) => {
    setEditingScreen(screen);
    setFormCode(screen.code);
    setFormTitle(screen.title);
    setFormDescription(screen.description || '');
    setFormModuleCode(screen.moduleCode);
    setFormPath(screen.path || '');
    setFormComponentName(screen.componentName || '');
    setFormSortOrder(screen.sortOrder || 1);

    setScreenModalOpen(true);
  };

  // Save Screen (Create or Edit)
  const handleSaveScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formTitle.trim()) {
      toast.error('Screen Code and Title are required');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(editingScreen ? 'Updating screen...' : 'Creating screen...');

    const payload: ScreenItem = {
      code: formCode.trim().toUpperCase(),
      title: formTitle.trim(),
      description: formDescription.trim(),
      moduleCode: formModuleCode,
      path: formPath.trim(),
      componentName: formComponentName.trim(),
      sortOrder: Number(formSortOrder),
    };

    try {
      if (editingScreen && !editingScreen.isPendingSync) {
        await axiosInstance.put(`/users/screen/${editingScreen.code}`, payload);
        toast.success('Screen updated successfully!', { id: toastId });
        setScreens((prev) =>
          prev.map((s) => (s.code === editingScreen.code ? { ...payload, isPendingSync: false } : s))
        );
      } else {
        await axiosInstance.post('/users/screen', payload);
        toast.success('Screen created successfully!', { id: toastId });
        setScreens((prev) =>
          editingScreen
            ? prev.map((s) => (s.code === editingScreen.code ? { ...payload, isPendingSync: false } : s))
            : [...prev, { ...payload, isPendingSync: false }]
        );
      }
      setScreenModalOpen(false);
      fetchScreens();
    } catch (err: any) {
      console.error('Error saving screen:', err);
      // Update local state gracefully even if server returned warning/mock mode
      if (editingScreen) {
        setScreens((prev) => prev.map((s) => (s.code === editingScreen.code ? payload : s)));
        toast.success('Screen updated locally!', { id: toastId });
      } else {
        setScreens((prev) => [...prev, payload]);
        toast.success('Screen added locally!', { id: toastId });
      }
      setScreenModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  // Open Delete Modal
  const handleOpenDeleteModal = (screen: ScreenItem) => {
    setScreenToDelete(screen);
    setDeleteModalOpen(true);
  };

  // Delete Screen
  const handleDeleteScreen = async () => {
    if (!screenToDelete) return;
    setDeleting(true);
    const toastId = toast.loading('Deleting screen...');

    try {
      if (!screenToDelete.isPendingSync) {
        await axiosInstance.delete(`/users/screen/${screenToDelete.code}`);
      }
      toast.success('Screen deleted successfully!', { id: toastId });
      setScreens((prev) => prev.filter((s) => s.code !== screenToDelete.code));
    } catch (err: any) {
      console.error('Error deleting screen:', err);
      setScreens((prev) => prev.filter((s) => s.code !== screenToDelete.code));
      toast.success('Screen removed locally!', { id: toastId });
    } finally {
      setDeleting(false);
      setDeleteModalOpen(false);
      setScreenToDelete(null);
    }
  };

  // Move item up or down within its module and auto-save new sort order
  const handleMoveScreen = async (moduleCode: string, index: number, direction: 'up' | 'down') => {
    const list = [...groupedScreens[moduleCode]];
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === list.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    // Swap items
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    // Re-index sortOrder
    const updatedList = list.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));

    // Update screens state
    setScreens((prev) => {
      const remaining = prev.filter((s) => s.moduleCode !== moduleCode);
      return [...remaining, ...updatedList];
    });

    // Update API in background
    try {
      const savedItems = updatedList.filter((item) => !item.isPendingSync);
      if (savedItems.length > 0) {
        await Promise.all(
          savedItems.map((item) =>
            axiosInstance.put(`/users/screen/${item.code}`, item)
          )
        );
      }
      toast.success(`Updated sort order for ${moduleCode}`);
    } catch (err) {
      console.error('Error auto-saving reordered sortOrder:', err);
    }
  };

  // HTML5 Drag and Drop Handlers
  const handleDragStart = (moduleCode: string, index: number) => {
    setDraggedItem({ moduleCode, index });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (moduleCode: string, dropIndex: number) => {
    if (!draggedItem || draggedItem.moduleCode !== moduleCode) return;
    const startIndex = draggedItem.index;
    if (startIndex === dropIndex) return;

    const list = [...groupedScreens[moduleCode]];
    const [removed] = list.splice(startIndex, 1);
    list.splice(dropIndex, 0, removed);

    // Re-index sortOrder
    const updatedList = list.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));

    setScreens((prev) => {
      const remaining = prev.filter((s) => s.moduleCode !== moduleCode);
      return [...remaining, ...updatedList];
    });

    setDraggedItem(null);

    // Persist changes to API
    try {
      const savedItems = updatedList.filter((item) => !item.isPendingSync);
      if (savedItems.length > 0) {
        await Promise.all(
          savedItems.map((item) =>
            axiosInstance.put(`/users/screen/${item.code}`, item)
          )
        );
      }
      toast.success(`Reordered screens in ${moduleCode}`);
    } catch (err) {
      console.error('Failed to update sortOrder after drag and drop:', err);
    }
  };

  // Download Excel Template
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        code: 'OPER',
        title: 'Operations Dashboard',
        description: 'Main operational overview and metrics dashboard',
        moduleCode: 'DASH',
        path: '/admin/dashboard/operations',
        componentName: 'OperationsDashboard',
        sortOrder: 1,
      },
      {
        code: 'PROD_LIST',
        title: 'Products List',
        description: 'Product catalog master management',
        moduleCode: 'PRODUCT',
        path: '/admin/products/list',
        componentName: 'ProductList',
        sortOrder: 1,
      },
      {
        code: 'CLIENT_PROF',
        title: 'Client Profile',
        description: 'Client account management and settings',
        moduleCode: 'CLIENT',
        path: '/admin/clients/profile',
        componentName: 'ClientProfile',
        sortOrder: 1,
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Screens');
    XLSX.writeFile(workbook, 'Screens_Import_Template.xlsx');
    toast.success('Excel template downloaded!');
  };

  // Handle Excel Bulk Upload
  const handleExcelUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select an Excel file');
      return;
    }

    setUploading(true);
    setUploadCompleted(false);
    setUploadLogs([]);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet);

        if (!rows || rows.length === 0) {
          toast.error('No rows found in Excel file');
          setUploading(false);
          return;
        }

        const logs: { code: string; status: 'pending' | 'success' | 'error'; message: string }[] = rows.map(
          (r) => ({
            code: r.code || r.Code || 'UNKNOWN',
            status: 'pending',
            message: 'Waiting...',
          })
        );
        setUploadLogs([...logs]);

        const updatedScreens = [...screens];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const payload: ScreenItem = {
            code: String(row.code || row.Code || '').trim().toUpperCase(),
            title: String(row.title || row.Title || '').trim(),
            description: String(row.description || row.Description || '').trim(),
            moduleCode: String(row.moduleCode || row.ModuleCode || 'DASH').trim().toUpperCase(),
            path: String(row.path || row.Path || '').trim(),
            componentName: String(row.componentName || row.ComponentName || '').trim(),
            sortOrder: Number(row.sortOrder || row.SortOrder || i + 1),
          };

          if (!payload.code || !payload.title) {
            logs[i] = { code: payload.code || `Row ${i + 1}`, status: 'error', message: 'Missing Code or Title' };
            setUploadLogs([...logs]);
            continue;
          }

          try {
            // Check if exists -> PUT else POST
            const exists = updatedScreens.some((s) => s.code === payload.code);
            if (exists) {
              await axiosInstance.put(`/users/screen/${payload.code}`, payload);
            } else {
              await axiosInstance.post('/users/screen', payload);
            }

            // Update local state array
            const existingIdx = updatedScreens.findIndex((s) => s.code === payload.code);
            if (existingIdx >= 0) {
              updatedScreens[existingIdx] = payload;
            } else {
              updatedScreens.push(payload);
            }

            logs[i] = { code: payload.code, status: 'success', message: 'Saved successfully' };
          } catch (err: any) {
            console.error(`Error uploading row ${payload.code}:`, err);
            // Graceful fallback: update local array
            const existingIdx = updatedScreens.findIndex((s) => s.code === payload.code);
            if (existingIdx >= 0) {
              updatedScreens[existingIdx] = payload;
            } else {
              updatedScreens.push(payload);
            }
            logs[i] = { code: payload.code, status: 'error', message: err.response?.data?.message || 'Saved locally' };
          }
          setUploadLogs([...logs]);
        }

        setScreens([...updatedScreens]);
        setUploadCompleted(true);
        toast.success('Excel upload process completed!');
      } catch (err: any) {
        console.error('Error parsing Excel file:', err);
        toast.error('Failed to parse Excel file.');
      } finally {
        setUploading(false);
      }
    };

    reader.readAsArrayBuffer(selectedFile);
  };

  const isModuleOrDescendantSelected = (m: ModuleCatalogItem): boolean => {
    if (moduleFilter === 'ALL' || m.code === moduleFilter) return true;
    const kids = m.id !== undefined && m.id !== null ? subModulesByParentId[m.id] || [] : [];
    return kids.some(isModuleOrDescendantSelected);
  };

  const hasSearchMatchInSubtree = (m: ModuleCatalogItem): boolean => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if ((groupedScreens[m.code] || []).length > 0) return true;
    if (m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)) return true;
    const kids = m.id !== undefined && m.id !== null ? subModulesByParentId[m.id] || [] : [];
    return kids.some(hasSearchMatchInSubtree);
  };

  const renderScreensTable = (modCode: string, list: ScreenItem[]) => {
    const allListSelected =
      list.length > 0 && list.every((s) => selectedScreenCodes.includes(s.code));
    const someListSelected =
      list.some((s) => selectedScreenCodes.includes(s.code)) && !allListSelected;

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-700 text-slate-400 uppercase tracking-wider">
              <th className="py-2.5 px-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={allListSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someListSelected;
                  }}
                  onChange={() => handleToggleSelectModuleScreens(list)}
                  className="w-4 h-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                  title="Select all screens in this module"
                />
              </th>
              <th className="py-2.5 px-3 w-12 text-center">Drag</th>
              <th className="py-2.5 px-3 w-16">Sort</th>
              <th className="py-2.5 px-3">Screen Code</th>
              <th className="py-2.5 px-3">Title & Description</th>
              <th className="py-2.5 px-3">Path</th>
              <th className="py-2.5 px-3">Component</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
            {list.map((scr, idx) => {
              const isRowSelected = selectedScreenCodes.includes(scr.code);
              return (
                <tr
                  key={scr.code}
                  draggable
                  onDragStart={() => handleDragStart(modCode, idx)}
                  onDragOver={handleDragOver}
                  onDrop={() => handleDrop(modCode, idx)}
                  className={`transition-colors group ${
                    isRowSelected
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {/* Multi-select checkbox */}
                  <td className="py-3 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isRowSelected}
                      onChange={() => handleToggleSelectScreen(scr.code)}
                      className="w-4 h-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                      aria-label={`Select ${scr.title} (${scr.code})`}
                    />
                  </td>

                  {/* Drag handle */}
                  <td className="py-3 px-3 text-center cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    <GripVertical size={16} className="mx-auto" />
                  </td>

              {/* Sort Order & Move Up/Down */}
              <td className="py-3 px-3">
                <div className="flex items-center gap-1">
                  <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-700 flex items-center justify-center text-[11px]">
                    {scr.sortOrder || idx + 1}
                  </span>
                  <div className="flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      disabled={idx === 0}
                      onClick={() => handleMoveScreen(modCode, idx, 'up')}
                      className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-500 disabled:opacity-30"
                      title="Move Up"
                    >
                      <ChevronUp size={12} />
                    </button>
                    <button
                      disabled={idx === list.length - 1}
                      onClick={() => handleMoveScreen(modCode, idx, 'down')}
                      className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-500 disabled:opacity-30"
                      title="Move Down"
                    >
                      <ChevronDown size={12} />
                    </button>
                  </div>
                </div>
              </td>

              {/* Screen Code */}
              <td className="py-3 px-3">
                <span className="font-mono font-700 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] border border-slate-200/80 dark:border-slate-700/80">
                  {scr.code}
                </span>
              </td>

              {/* Title & Description */}
              <td className="py-3 px-3 max-w-xs">
                <div className="flex items-center gap-1.5">
                  <p className="font-700 text-slate-800 dark:text-white truncate">{scr.title}</p>
                  {scr.isPendingSync && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60">
                      Pending Sync
                    </span>
                  )}
                </div>
                {scr.description && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {scr.description}
                  </p>
                )}
              </td>

              {/* Path */}
              <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {scr.path ? (
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-800/40">
                    {scr.path}
                  </span>
                ) : (
                  <span className="text-slate-400">-</span>
                )}
              </td>

              {/* Component Name */}
              <td className="py-3 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {scr.componentName || '-'}
              </td>

              {/* Actions */}
              <td className="py-3 px-3 text-right">
                <div className="flex items-center justify-end gap-1.5">
                  {scr.isPendingSync && (
                    <button
                      type="button"
                      onClick={() => handleSaveSinglePendingScreen(scr)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors flex items-center gap-1"
                      title="Save this menu screen to server"
                    >
                      <Plus size={12} />
                      Save
                    </button>
                  )}
                  <button
                    onClick={() => handleOpenEditModal(scr)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                    title="Edit Screen"
                  >
                    <Edit2 size={14} />
                  </button>

                  <button
                    onClick={() => handleOpenDeleteModal(scr)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                    title="Delete Screen"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
            </tr>
              );
            })}
        </tbody>
      </table>
    </div>
    );
  };

  const renderModuleCard = (
    mod: ModuleCatalogItem,
    depth: number = 0,
    parentMatchedFilter: boolean = false
  ): React.ReactNode => {
    if (moduleFilter !== 'ALL' && !parentMatchedFilter && !isModuleOrDescendantSelected(mod)) {
      return null;
    }
    if (searchQuery.trim() !== '' && !hasSearchMatchInSubtree(mod)) {
      return null;
    }

    const thisMatchedFilter = parentMatchedFilter || moduleFilter === 'ALL' || mod.code === moduleFilter;
    const list = groupedScreens[mod.code] || [];
    const selectedInModCount = list.filter((s) => selectedScreenCodes.includes(s.code)).length;
    const childMods = mod.id !== undefined && mod.id !== null ? subModulesByParentId[mod.id] || [] : [];
    const visibleChildren = childMods.filter(
      (c) =>
        (thisMatchedFilter || isModuleOrDescendantSelected(c)) &&
        (searchQuery.trim() === '' || hasSearchMatchInSubtree(c))
    );
    const isSubModule = depth > 0;
    const isOpen =
      searchQuery.trim() !== '' ||
      (moduleFilter !== 'ALL' && (mod.code === moduleFilter || !thisMatchedFilter)) ||
      !!openAccordions[mod.code];

    return (
      <div
        key={mod.code}
        className={`rounded-2xl border shadow-xs overflow-hidden transition-all duration-200 ${
          isSubModule
            ? 'bg-slate-50/40 dark:bg-slate-900/70 border-purple-200/80 dark:border-purple-800/50'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80'
        }`}
      >
        {/* Accordion Header */}
        <div
          onClick={() => toggleAccordion(mod.code)}
          className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 cursor-pointer select-none transition-colors border-b ${
            isSubModule
              ? 'bg-purple-50/50 dark:bg-purple-950/20 hover:bg-purple-50 dark:hover:bg-purple-950/35 border-purple-200/60 dark:border-purple-800/40'
              : 'bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/80 border-slate-200/60 dark:border-slate-800/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`p-2 rounded-xl font-800 text-xs tracking-wider shrink-0 ${
                isSubModule
                  ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300'
                  : 'bg-primary/10 text-primary'
              }`}
            >
              {mod.code}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-700 text-slate-800 dark:text-white flex flex-wrap items-center gap-2">
                {mod.name}
                {isSubModule && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                    Sub-Module
                  </span>
                )}
                <span className="text-[11px] font-600 px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {list.length} {list.length === 1 ? 'screen' : 'screens'}
                </span>
                {childMods.length > 0 && (
                  <span className="text-[11px] font-600 px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300">
                    {childMods.length} {childMods.length === 1 ? 'sub-module' : 'sub-modules'}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{mod.description}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {mod.id !== undefined && mod.id !== null && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenAddModuleModal(mod.id);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-600 bg-white dark:bg-slate-800 text-purple-600 dark:text-purple-400 border border-slate-200 dark:border-slate-700 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white transition-colors flex items-center gap-1"
                title={`Create sub-module under ${mod.code}`}
              >
                <Plus size={13} />
                Sub-Module
              </button>
            )}
            {list.length > 0 && modules.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenMoveModuleModal(mod.code, mod.name);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-600 bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 dark:hover:text-white transition-colors flex items-center gap-1"
                title={
                  selectedInModCount > 0
                    ? `Move ${selectedInModCount} selected screen(s) from ${mod.code}`
                    : `Select and move screens from ${mod.code}`
                }
              >
                <ArrowRightLeft size={13} />
                {selectedInModCount > 0 ? `Move Selected (${selectedInModCount})` : 'Move Screens'}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenCreateModal(mod.code);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-600 bg-white dark:bg-slate-800 text-primary border border-slate-200 dark:border-slate-700 hover:bg-primary hover:text-white transition-colors flex items-center gap-1"
            >
              <Plus size={13} />
              Add Screen
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenEditModuleModal(mod);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
              title={`Edit Module ${mod.code}`}
            >
              <Edit2 size={14} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setModuleToDelete({ code: mod.code, name: mod.name });
                setDeleteModuleModalOpen(true);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
              title={`Delete Module ${mod.code}`}
            >
              <Trash2 size={14} />
            </button>
            {isOpen ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
          </div>
        </div>

        {/* Accordion Content */}
        {isOpen && (
          <div className="p-4 bg-white dark:bg-slate-900 space-y-4">
            {/* Nested Sub-Modules */}
            {visibleChildren.length > 0 && (
              <div className="space-y-3 pl-3 sm:pl-5 border-l-2 border-purple-200 dark:border-purple-800/60">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-700 uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                    <Folder size={13} />
                    Sub-Modules ({visibleChildren.length})
                  </span>
                </div>
                {visibleChildren.map((child) => renderModuleCard(child, depth + 1, thisMatchedFilter))}
              </div>
            )}

            {/* Direct Screens in this Module / Sub-Module */}
            {list.length > 0 ? (
              renderScreensTable(mod.code, list)
            ) : childMods.length === 0 ? (
              <div className="text-center py-8 text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <FileText size={28} className="mx-auto mb-2 opacity-50" />
                <p className="text-xs font-600">No screens configured for {mod.name}</p>
                <div className="mt-2 flex items-center justify-center gap-4">
                  <button
                    onClick={() => handleOpenCreateModal(mod.code)}
                    className="text-xs font-700 text-primary hover:underline"
                  >
                    + Add First Screen
                  </button>
                  {mod.id !== undefined && mod.id !== null && (
                    <button
                      onClick={() => handleOpenAddModuleModal(mod.id)}
                      className="text-xs font-700 text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      + Add Sub-Module
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  };

  return (
    <AdminLayout
      fullWidth={true}
      screenFit={true}
      pageTitle="Screens Management"
      pageSubtitle="Configure screen routes, component mappings, and drag-and-drop sort order grouped by module."
      pageIcon={<Layout className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
    >
      <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-hidden">

        {/* Filter Controls & Summary Statistics Toolbar Card (Matching /admin/user/roles/list design) */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 shrink-0">
          <div className="border-b border-slate-100 dark:border-slate-800/80 pb-3 flex flex-wrap items-center justify-between gap-3">
            {/* Inline Summary Statistics */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
                <Layout size={16} className="text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Screens Summary
                </h3>
              </div>

              {/* Stats 1: Total Listed */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Screens:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{screens.length}</span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stats 2: Saved on Server */}
              <div className="flex items-center gap-1.5 shrink-0">
                <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Saved on Server:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{serverScreens.length}</span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stats 3: Active Modules */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Folder size={14} className="text-purple-600 dark:text-purple-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Active Modules:</span>
                <span className="font-bold text-purple-600 dark:text-purple-400">{modules.length}</span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stats 4: Menu Screens */}
              <div className="flex items-center gap-1.5 shrink-0">
                <ListChecks size={14} className="text-sky-600 dark:text-sky-400" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">Menu Screens:</span>
                <span className="font-bold text-sky-600 dark:text-sky-400">{ALL_APP_SCREENS.length}</span>
              </div>

              <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />

              {/* Stats 5: Pending Sync */}
              <button
                type="button"
                onClick={handleOpenSyncModal}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-xs font-semibold transition-all shrink-0 ${
                  missingScreens.length > 0 || missingModules.length > 0
                    ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
                    : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                }`}
                title="Check missing menu screens against server"
              >
                {missingScreens.length > 0 || missingModules.length > 0 ? (
                  <>
                    <AlertCircle size={13} />
                    <span>Pending Sync: {missingScreens.length}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={13} />
                    <span>All {ALL_APP_SCREENS.length} Synced</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Search Box, Filter & Action Buttons Row */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search screens by code, title or path..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="py-2 px-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none font-semibold"
              >
                <option value="ALL">All Modules ({modules.length})</option>
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {getModuleOptionLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            {/* Action Buttons: Template, Upload Excel, Refresh, Add Module, Add Screen, Expand/Collapse All */}
            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto justify-end">
              <button
                onClick={handleDownloadTemplate}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1.5 border border-slate-200/60 dark:border-slate-700"
                title="Download Excel Template"
              >
                <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" />
                Template
              </button>

              <button
                onClick={() => {
                  setSelectedFile(null);
                  setUploadLogs([]);
                  setUploadCompleted(false);
                  setUploadModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1.5 border border-slate-200/60 dark:border-slate-700"
                title="Upload screens from Excel file"
              >
                <Upload size={14} className="text-blue-600 dark:text-blue-400" />
                Upload Excel
              </button>

              <button
                onClick={fetchScreens}
                disabled={loading}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
                title="Refresh screens list"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin text-indigo-600' : ''} />
              </button>

              <button
                onClick={expandAll}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition border border-slate-200/60 dark:border-slate-700"
                title="Expand all accordions"
              >
                Expand All
              </button>

              <button
                onClick={collapseAll}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition border border-slate-200/60 dark:border-slate-700"
                title="Collapse all accordions"
              >
                Collapse All
              </button>

              <button
                onClick={() => handleOpenAddModuleModal()}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-purple-600 hover:bg-purple-700 text-white transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus size={14} />
                Add Module
              </button>

              <button
                type="button"
                onClick={handleOpenSyncModal}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all shadow-xs flex items-center gap-1.5 border ${
                  missingScreens.length > 0 || missingModules.length > 0
                    ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                    : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <Sparkles size={14} />
                {missingScreens.length > 0
                  ? `Sync Missing (${missingScreens.length})`
                  : 'Audit Screens'}
              </button>
              <button
                onClick={() => handleOpenCreateModal()}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus size={14} />
                Add Screen
              </button>
            </div>
          </div>
        </div>

        {(missingScreens.length > 0 || missingModules.length > 0) && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                All <strong>{ALL_APP_SCREENS.length}</strong> menu screens are shown in their respective modules.{' '}
                <strong>{missingScreens.length}</strong> missing menu screen{missingScreens.length === 1 ? '' : 's'}
                {missingModules.length > 0 ? ` and ${missingModules.length} missing module${missingModules.length === 1 ? '' : 's'}` : ''}{' '}
                are marked <span className="font-mono font-bold">Pending Sync</span> and not yet saved to the backend.
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenSyncModal}
              className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Sparkles size={13} />
              Sync Missing ({missingScreens.length})
            </button>
          </div>
        )}

        {selectedScreenCodes.length > 0 && (
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
              <CheckSquare size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>
                <strong>{selectedScreenCodes.length}</strong> screen{selectedScreenCodes.length === 1 ? '' : 's'} selected
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedScreenCodes([])}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={handleOpenMoveSelectedModal}
                className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center gap-1.5 transition-colors"
              >
                <ArrowRightLeft size={13} />
                Move Selected to Module ({selectedScreenCodes.length})
              </button>
            </div>
          </div>
        )}

        {/* Modules Accordion List (Hierarchical Parent -> Sub-Modules -> Screens) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto scrollbar-thin space-y-4">
          {topLevelModules.map((mod) => renderModuleCard(mod, 0, false))}
        </div>

        {/* Create / Edit Screen Modal */}
        <Modal
          open={screenModalOpen}
          onClose={() => setScreenModalOpen(false)}
          title={editingScreen ? 'Edit Screen' : 'Create New Screen'}
          subtitle="Configure application module screen mapping & sort order"
          size="lg"
          footer={
            <>
              <button
                type="button"
                onClick={() => setScreenModalOpen(false)}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="screen-form"
                disabled={saving}
                style={{ backgroundColor: 'var(--primary)', color: '#ffffff' }}
                className="px-5 py-2 text-xs font-700 rounded-xl hover:opacity-95 transition-opacity disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    {editingScreen ? 'Update Screen' : 'Create Screen'}
                  </>
                )}
              </button>
            </>
          }
        >
          <form id="screen-form" onSubmit={handleSaveScreen} className="space-y-4 py-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Screen Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. OPER, PROD_LIST"
                  disabled={!!editingScreen}
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40 uppercase disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Module <span className="text-red-500">*</span>
                </label>
                <select
                  value={formModuleCode}
                  onChange={(e) => setFormModuleCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-600 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {modules.map((m) => (
                    <option key={m.code} value={m.code}>
                      {getModuleOptionLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                Screen Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Operations Dashboard"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Path / Route
                </label>
                <input
                  type="text"
                  placeholder="e.g. /admin/dashboard/operations"
                  value={formPath}
                  onChange={(e) => setFormPath(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Component Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. OperationsDashboard"
                  value={formComponentName}
                  onChange={(e) => setFormComponentName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={1}
                  value={formSortOrder}
                  onChange={(e) => setFormSortOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                placeholder="Optional description of screen purpose or capabilities..."
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </form>
        </Modal>

        {/* Delete Confirmation Modal */}
        <Modal
          open={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete Screen"
          size="sm"
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteScreen}
                disabled={deleting}
                className="px-4 py-2 text-xs font-700 rounded-xl bg-red-600 hover:bg-red-700 text-white transition-colors flex items-center gap-1.5"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </>
          }
        >
          <div className="py-3 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Are you sure you want to delete screen{' '}
                <span className="font-mono font-700 text-slate-900 dark:text-white">{screenToDelete?.code}</span>?
              </p>
              <p className="text-[11px] text-slate-400 mt-1">This action cannot be undone.</p>
            </div>
          </div>
        </Modal>

        {/* Excel Upload Modal */}
        <Modal
          open={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          title="Bulk Excel Import"
          subtitle="Upload screens list from Excel file (.xlsx, .csv)"
          size="lg"
          footer={
            <>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Close
              </button>
              {!uploadCompleted && (
                <button
                  type="button"
                  onClick={handleExcelUpload}
                  disabled={!selectedFile || uploading}
                  style={{ backgroundColor: 'var(--primary)', color: '#ffffff' }}
                  className="px-5 py-2 text-xs font-700 rounded-xl hover:opacity-95 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {uploading ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      Uploading Rows...
                    </>
                  ) : (
                    <>
                      <Upload size={14} />
                      Process File
                    </>
                  )}
                </button>
              )}
            </>
          }
        >
          <div className="space-y-4 py-2">
            <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-6 text-center bg-slate-50/50 dark:bg-slate-800/30">
              <Upload size={32} className="mx-auto text-slate-400 mb-2" />
              <p className="text-xs font-700 text-slate-700 dark:text-slate-300">
                Select an Excel or CSV file to import
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Supported formats: .xlsx, .xls, .csv</p>

              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setUploadCompleted(false);
                  setUploadLogs([]);
                }}
                className="mt-4 text-xs mx-auto block file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-700 file:bg-primary file:text-white hover:file:opacity-90 cursor-pointer"
              />

              {selectedFile && (
                <p className="mt-2 text-xs font-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
                  <CheckCircle2 size={14} />
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>

            {/* Execution logs */}
            {uploadLogs.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50 dark:bg-slate-900 max-h-48 overflow-y-auto space-y-1.5 scrollbar-thin">
                <p className="text-[11px] font-700 text-slate-500 uppercase tracking-wider mb-2">Import Logs</p>
                {uploadLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/60 last:border-none"
                  >
                    <span className="font-mono font-700 text-slate-800 dark:text-slate-200">{log.code}</span>
                    <span
                      className={`text-[11px] font-600 ${
                        log.status === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : log.status === 'error'
                          ? 'text-red-500'
                          : 'text-amber-500'
                      }`}
                    >
                      {log.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>

        {/* Add / Edit Module Modal */}
        <Modal
          open={addModuleModalOpen}
          onClose={() => {
            setAddModuleModalOpen(false);
            setEditingModule(null);
          }}
          title={editingModule ? 'Edit Module' : 'Add New Module'}
          subtitle={
            editingModule
              ? `Update module "${editingModule.code}" details or parent module`
              : 'Create a new module or sub-module for organizing screens'
          }
          size="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setAddModuleModalOpen(false);
                  setEditingModule(null);
                }}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-module-form"
                disabled={creatingModule}
                className="px-5 py-2 text-xs font-700 rounded-xl bg-purple-600 hover:bg-purple-700 text-white transition-opacity disabled:opacity-50 flex items-center gap-1.5"
              >
                {creatingModule ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    {editingModule ? 'Updating...' : 'Creating...'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    {editingModule ? 'Update Module' : 'Create Module'}
                  </>
                )}
              </button>
            </>
          }
        >
          <form id="add-module-form" onSubmit={handleCreateModuleSubmit} className="space-y-4 py-2">
            <div>
              <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                Parent Module (Optional)
              </label>
              <select
                value={modParentId}
                onChange={(e) => setModParentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-600 focus:outline-none focus:ring-2 focus:ring-purple-500/40"
              >
                <option value="">None (Top-Level Module)</option>
                {modules
                  .filter(
                    (m) =>
                      m.id !== undefined &&
                      m.id !== null &&
                      !excludedParentIdsForEdit.has(m.id)
                  )
                  .map((m) => (
                    <option key={m.code} value={String(m.id)}>
                      {getModuleOptionLabel(m)} [ID: {m.id}]
                    </option>
                  ))}
              </select>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Leave empty for a top-level module, or choose a parent module to create a sub-module.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Module Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingModule}
                  placeholder="e.g. TSTMST, INVENTORY"
                  value={modCode}
                  onChange={(e) => setModCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40 uppercase disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Module Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TEST MASTER"
                  value={modName}
                  onChange={(e) => setModName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Icon (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. box, folder"
                  value={modIcon}
                  onChange={(e) => setModIcon(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={0}
                  value={modSortOrder}
                  onChange={(e) => setModSortOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                placeholder="Description of module function..."
                value={modDescription}
                onChange={(e) => setModDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
              />
            </div>
          </form>
        </Modal>

        {/* Delete Module Confirmation Modal */}
        <Modal
          open={deleteModuleModalOpen}
          onClose={() => setDeleteModuleModalOpen(false)}
          title="Delete Module"
          size="sm"
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteModuleModalOpen(false)}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteModuleConfirm}
                disabled={deletingModule}
                className="px-4 py-2 text-xs font-700 rounded-xl bg-red-600 hover:bg-red-700 text-white transition-colors flex items-center gap-1.5"
              >
                {deletingModule ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </>
          }
        >
          <div className="py-3 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Are you sure you want to delete module{' '}
                <span className="font-mono font-700 text-slate-900 dark:text-white">{moduleToDelete?.code}</span> ({moduleToDelete?.name})?
              </p>
              <p className="text-[11px] text-slate-400 mt-1">This action cannot be undone.</p>
            </div>
          </div>
        </Modal>

        {/* Missing Screens Audit & Sync Modal */}
        <Modal
          open={syncModalOpen}
          onClose={() => {
            if (!syncingMissing) setSyncModalOpen(false);
          }}
          title="Menu Screens Audit & Sync"
          size="xl"
          footer={
            <div className="flex items-center justify-between w-full gap-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Selected: <span className="font-bold text-slate-800 dark:text-slate-100">{selectedMissingCodes.length}</span> of {missingScreens.length} missing screens
                {missingModules.length > 0 && (
                  <span className="ml-2 text-amber-600 dark:text-amber-400 font-semibold">
                    (+{missingModules.length} missing modules will be created first)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  disabled={syncingMissing}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
                >
                  Close
                </button>
                {missingScreens.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncSelectedMissing}
                    disabled={syncingMissing || (selectedMissingCodes.length === 0 && missingModules.length === 0)}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={syncingMissing ? 'animate-spin' : ''} />
                    {syncingMissing
                      ? `Syncing (${syncProgress?.completed || 0}/${syncProgress?.total || 0})...`
                      : `Add ${selectedMissingCodes.length} Missing Screen${selectedMissingCodes.length === 1 ? '' : 's'} to Modules`}
                  </button>
                )}
              </div>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Audit Banner */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Menu Screens</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{ALL_APP_SCREENS.length}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-200/70 dark:border-indigo-800/50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Saved on Server</div>
                <div className="text-lg font-bold text-indigo-700 dark:text-indigo-300">{serverScreens.length}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-800/50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">Missing Screens</div>
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300">{missingScreens.length}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-900/20 border border-purple-200/70 dark:border-purple-800/50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">Missing Modules</div>
                <div className="text-lg font-bold text-purple-700 dark:text-purple-300">{missingModules.length}</div>
              </div>
            </div>

            {missingModules.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200">
                <span className="font-bold">Missing Modules:</span>{' '}
                {missingModules.map((m) => `${m.code} (${m.name})`).join(', ')}. These will be created automatically before syncing their screens.
              </div>
            )}

            {syncProgress && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                  <span>
                    Sync Progress: {syncProgress.completed} / {syncProgress.total}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Created: {syncProgress.createdModules} modules, {syncProgress.createdScreens} screens
                  </span>
                </div>
                {syncProgress.failed.length > 0 && (
                  <div className="max-h-24 overflow-y-auto space-y-1 text-[11px] text-red-600 dark:text-red-400">
                    {syncProgress.failed.map((f, i) => (
                      <div key={i}>
                        <span className="font-mono font-bold">{f.code}</span>: {f.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {missingScreens.length === 0 && missingModules.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 size={36} className="mx-auto text-emerald-500" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  All {ALL_APP_SCREENS.length} application screens are already registered!
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Every route across all {APP_MODULE_CATALOG.length} modules matches your current screen list.
                </p>
              </div>
            ) : (
              <>
                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={syncSearch}
                      onChange={(e) => setSyncSearch(e.target.value)}
                      placeholder="Filter missing screens by code, title, or path..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>
                  <select
                    value={syncModuleFilter}
                    onChange={(e) => setSyncModuleFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium"
                  >
                    <option value="ALL">All Modules ({missingScreens.length})</option>
                    {APP_MODULE_CATALOG.filter((m) => (missingModuleCounts[m.code] || 0) > 0).map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.name} ({missingModuleCounts[m.code]})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSelectAllFilteredMissing}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {filteredMissingScreens.length > 0 &&
                    filteredMissingScreens.every((s) => selectedMissingCodes.includes(s.code))
                      ? 'Deselect Visible'
                      : 'Select Visible'}
                  </button>
                </div>

                {/* Missing Screens Table */}
                <div className="max-h-[360px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 z-10">
                      <tr>
                        <th className="py-2 px-3 w-8"></th>
                        <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300">Module</th>
                        <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300">Code</th>
                        <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300">Title</th>
                        <th className="py-2 px-3 font-bold text-slate-600 dark:text-slate-300">Route Path</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredMissingScreens.map((item: AppScreenDefinition) => {
                        const checked = selectedMissingCodes.includes(item.code);
                        return (
                          <tr
                            key={item.code}
                            onClick={() => !syncingMissing && handleToggleMissingCode(item.code)}
                            className={`cursor-pointer transition-colors ${
                              checked
                                ? 'bg-indigo-50/50 dark:bg-indigo-900/15'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <td className="py-2 px-3">
                              {checked ? (
                                <CheckSquare size={15} className="text-indigo-600 dark:text-indigo-400" />
                              ) : (
                                <Square size={15} className="text-slate-400" />
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300">
                                {item.moduleCode}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                              {item.code}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700 dark:text-slate-200">
                              {item.title}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {item.path}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </Modal>

        {/* Bulk Move Module Screens Modal */}
        <Modal
          open={moveModalOpen}
          onClose={() => !movingScreens && setMoveModalOpen(false)}
          title="Move Screens to Module"
          subtitle={
            moveSourceModule
              ? `Select screens from ${moveSourceModule.name} (${moveSourceModule.code}) to move`
              : `Select from ${moveModalCandidateCodes.length} chosen screen(s) to move`
          }
          size="lg"
          footer={
            <>
              <button
                type="button"
                disabled={movingScreens}
                onClick={() => setMoveModalOpen(false)}
                className="px-4 py-2 text-xs font-600 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
              >
                {moveProgress && !movingScreens ? 'Close' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={movingScreens || !moveTargetModule || moveModalCheckedCodes.length === 0}
                onClick={handleConfirmMoveModuleScreens}
                style={{ backgroundColor: 'var(--primary)', color: '#ffffff' }}
                className="px-5 py-2 text-xs font-700 rounded-xl hover:opacity-95 transition-opacity disabled:opacity-50 flex items-center gap-1.5"
              >
                {movingScreens ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    Moving ({moveProgress?.completed || 0}/{moveProgress?.total || 0})...
                  </>
                ) : (
                  <>
                    <ArrowRightLeft size={14} />
                    Move {moveModalCheckedCodes.length} Screen{moveModalCheckedCodes.length === 1 ? '' : 's'}
                  </>
                )}
              </button>
            </>
          }
        >
          {(() => {
            const candidateSet = new Set(moveModalCandidateCodes);
            const candidateScreens = screens
              .filter((s) => candidateSet.has(s.code))
              .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
            const mq = moveModalSearch.trim().toLowerCase();
            const filteredCandidates = mq
              ? candidateScreens.filter(
                  (s) =>
                    s.code.toLowerCase().includes(mq) ||
                    s.title.toLowerCase().includes(mq) ||
                    (s.path || '').toLowerCase().includes(mq) ||
                    s.moduleCode.toLowerCase().includes(mq)
                )
              : candidateScreens;
            const filteredCodes = filteredCandidates.map((s) => s.code);
            const allFilteredChecked =
              filteredCodes.length > 0 &&
              filteredCodes.every((c) => moveModalCheckedCodes.includes(c));

            return (
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                      From Module
                    </label>
                    <div className="px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-600 text-slate-700 dark:text-slate-200">
                      {moveSourceModule
                        ? `${moveSourceModule.name} (${moveSourceModule.code})`
                        : 'Multiple Selected Modules'}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-700 text-slate-700 dark:text-slate-300 mb-1">
                      Target Module <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={moveTargetModule}
                      disabled={movingScreens}
                      onChange={(e) => setMoveTargetModule(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-600 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
                    >
                      {modules
                        .filter((m) => !moveSourceModule || m.code !== moveSourceModule.code)
                        .map((m) => (
                          <option key={m.code} value={m.code}>
                            {getModuleOptionLabel(m)}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Multi-select checklist of screens to move */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={moveModalSearch}
                        disabled={movingScreens}
                        onChange={(e) => setMoveModalSearch(e.target.value)}
                        placeholder="Filter screens to move..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Selected: <strong className="text-slate-800 dark:text-white">{moveModalCheckedCodes.length}</strong> / {candidateScreens.length}
                      </span>
                      <button
                        type="button"
                        disabled={movingScreens || filteredCodes.length === 0}
                        onClick={() => {
                          if (allFilteredChecked) {
                            setMoveModalCheckedCodes((prev) =>
                              prev.filter((c) => !filteredCodes.includes(c))
                            );
                          } else {
                            setMoveModalCheckedCodes((prev) =>
                              Array.from(new Set([...prev, ...filteredCodes]))
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50"
                      >
                        {allFilteredChecked ? 'Unselect All' : 'Select All'}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCandidates.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No matching screens.
                      </div>
                    ) : (
                      filteredCandidates.map((scr) => {
                        const checked = moveModalCheckedCodes.includes(scr.code);
                        return (
                          <label
                            key={scr.code}
                            className={`flex items-center gap-3 px-3 py-2 text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-indigo-50/50 dark:bg-indigo-950/30'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={movingScreens}
                              onChange={() =>
                                setMoveModalCheckedCodes((prev) =>
                                  prev.includes(scr.code)
                                    ? prev.filter((c) => c !== scr.code)
                                    : [...prev, scr.code]
                                )
                              }
                              className="w-4 h-4 rounded border-slate-300 accent-indigo-600 cursor-pointer shrink-0"
                            />
                            <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                              {scr.code}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {scr.title}
                              </p>
                              {scr.path && (
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                  {scr.path}
                                </p>
                              )}
                            </div>
                            {!moveSourceModule && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 shrink-0">
                                {scr.moduleCode}
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                {moveProgress && (
                  <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs">
                    <div className="flex items-center justify-between font-600 text-slate-700 dark:text-slate-200">
                      <span>
                        Progress: {moveProgress.completed} / {moveProgress.total}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Moved: {moveProgress.movedCount}
                      </span>
                    </div>
                    {moveProgress.failed.length > 0 && (
                      <div className="max-h-36 overflow-y-auto rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-slate-950 p-2 space-y-1">
                        <p className="font-bold text-rose-600 dark:text-rose-400">
                          Failed ({moveProgress.failed.length}):
                        </p>
                        {moveProgress.failed.map((f) => (
                          <p key={f.code} className="text-[11px] text-rose-700 dark:text-rose-300 font-mono">
                            {f.code}: {f.reason}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </Modal>
      </div>
    </AdminLayout>
  );
}
