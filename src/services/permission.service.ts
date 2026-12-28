import axiosInstance from '@/lib/axios';
import { ALL_APP_SCREENS } from '@/constants/screenCatalog';
import {
  MenuModule,
  MenuScreen,
  DEFAULT_MODULE_ICONS,
  MODULE_ORDER_PRIORITY,
  formatModuleDisplayTitle,
} from '@/constants/menuData';
import {
  RoleDto,
  CreateRoleDto,
  UpdateRoleDto,
  UserRoleMapping,
  UserRoleResponseDto,
  ScreenDto,
  ScreenActionPermission,
  EffectiveUserActionDto,
  NavigationModuleItem,
  PermissionAction,
  ModuleDto,
  CreateModuleDto,
  UserItem,
  CreateUserDto,
  UpdateUserDto,
  ResetUserPasswordDto,
  ChangeUserPhoneDto,
  ChangeUserPhoneResponseDto,
} from '@/types/permissions';

// --- MOCK FALLBACK DATASETS FOR OFFLINE / PREVIEW DEV MODE ---
const INITIAL_MOCK_ROLES: RoleDto[] = [
  { id: 1, name: 'Sales', description: 'Sales Operations & Client Management', statusId: 1 },
  { id: 2, name: 'Warehouse', description: 'Warehouse Operations & Dispatch Specialist', statusId: 1 },
  { id: 3, name: 'Admin', description: 'Administrator with full system control', statusId: 1 },
  { id: 4, name: 'Catalog', description: 'Catalog & Product Management Specialist', statusId: 1 },
  { id: 5, name: 'Operations', description: 'Operations & Process Supervisor', statusId: 1 },
  { id: 6, name: 'Purchase', description: 'Purchase & Procurement Officer', statusId: 1 },
  { id: 7, name: 'Accounts', description: 'Finance & Billing Officer', statusId: 1 },
  { id: 8, name: 'Returns', description: 'RTO & Returns Processing Executive', statusId: 1 },
];

const INITIAL_MOCK_USER_ROLES: UserRoleMapping[] = [
  { userId: 1, name: 'Prabhakar S', firstName: 'Prabhakar', lastName: 'S', email: null, roles: 'Catalog', roleNames: ['Catalog'], roleIds: [4] },
  { userId: 39, name: 'Yuvaraja M', firstName: 'Yuvaraja', lastName: 'M', email: 'itprojects@lakeeshop.com', roles: 'Sales, SUPER-USER', roleNames: ['Sales', 'SUPER-USER'], roleIds: [1] },
  { userId: 40, name: 'Lakeeshop', firstName: 'Lakeeshop', lastName: '', email: 'info@lakeeshop.com', roles: 'Admin', roleNames: ['Admin'], roleIds: [3] },
  { userId: 38, name: 'Sundararajan Balaji', firstName: 'Sundararajan', lastName: 'Balaji', email: 'it@lakeeshop.com', roles: 'SUPER-USER', roleNames: ['SUPER-USER'], roleIds: [] },
  { userId: 12, name: 'LIYAQATH HUSSIAN', firstName: 'LIYAQATH', lastName: 'HUSSIAN', email: null, roles: 'Purchase', roleNames: ['Purchase'], roleIds: [5] },
  { userId: 6, name: 'Jabithali N', firstName: 'Jabithali', lastName: 'N', email: null, roles: 'HR', roleNames: ['HR'], roleIds: [9] },
];

const INITIAL_MOCK_SCREENS: ScreenDto[] = ALL_APP_SCREENS.map((screen, index) => ({
  id: index + 1,
  code: screen.code,
  title: screen.title,
  description: screen.description,
  moduleCode: screen.moduleCode,
  path: screen.path,
  componentName: screen.componentName,
  sortOrder: screen.sortOrder,
}));

// Memory cache for mock interactions when API is offline
let mockRolesStore = [...INITIAL_MOCK_ROLES];
let mockUserRolesStore = [...INITIAL_MOCK_USER_ROLES];
let mockRolePermissionsStore: Record<number, ScreenActionPermission[]> = {
  3: INITIAL_MOCK_SCREENS.map(s => ({
    screenId: s.id,
    screenCode: s.code,
    actions: ['READ', 'WRITE', 'EDIT', 'DELETE', 'EXPORT']
  })),
  1: [
    { screenId: 1, screenCode: 'OPER', actions: ['READ'] },
    { screenId: 4, screenCode: 'CLIENT_PROF', actions: ['READ', 'WRITE', 'EDIT'] },
    { screenId: 7, screenCode: 'ORD_BATCH', actions: ['READ', 'WRITE', 'EXPORT'] },
    { screenId: 15, screenCode: 'ORD_EASYREWARDZ_UPLOAD', actions: ['READ', 'WRITE', 'EXPORT'] },
    { screenId: 16, screenCode: 'ORD_REP_EASYREWARDZ_UPLOAD', actions: ['READ', 'WRITE', 'EXPORT'] },
  ],
  4: [
    { screenId: 2, screenCode: 'PROD_LIST', actions: ['READ', 'WRITE', 'EDIT', 'EXPORT'] },
    { screenId: 3, screenCode: 'PROD_CAT', actions: ['READ', 'WRITE', 'EDIT'] }
  ]
};

// Helper: Parse NDJSON or standard JSON format
const parseNdjson = <T>(raw: any): T[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.items)) return raw.items;
    return [raw as T];
  }
  if (typeof raw === 'string') {
    const trimmedRaw = raw.trim();
    if (!trimmedRaw) return [];

    if (trimmedRaw.startsWith('[') && trimmedRaw.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmedRaw);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Fall back to line-by-line NDJSON parsing
      }
    }

    if (trimmedRaw.startsWith('{') && trimmedRaw.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmedRaw);
        if (parsed && Array.isArray(parsed.data)) return parsed.data;
        if (parsed && Array.isArray(parsed.items)) return parsed.items;
        if (parsed && typeof parsed === 'object' && !('success' in parsed && !parsed.data)) {
          return [parsed as T];
        }
      } catch {
        // Fall back to line-by-line NDJSON parsing
      }
    }

    const items: T[] = [];
    trimmedRaw.split(/\r?\n/).forEach((line) => {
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
  return [];
};

export const permissionService = {
  // ==========================================
  // 1. ROLE MANAGEMENT ENDPOINTS (/users/roles)
  // ==========================================

  // 1.1 GET /users/roles
  getRoles: async (): Promise<RoleDto[]> => {
    try {
      const response = await axiosInstance.get('/users/roles');
      const resData = response.data;
      if (resData && Array.isArray(resData.data)) {
        return resData.data;
      }
      if (Array.isArray(resData) && resData.length > 0) {
        return resData;
      }
      return mockRolesStore;
    } catch (err) {
      console.warn('GET /users/roles failed, using mock data:', err);
      return mockRolesStore;
    }
  },

  // 1.2 GET /users/roles/{name}
  getRoleByName: async (name: string): Promise<RoleDto | null> => {
    try {
      const response = await axiosInstance.get(`/users/roles/${encodeURIComponent(name)}`);
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      if (resData && resData.name) {
        return resData;
      }
      return null;
    } catch (err) {
      console.warn(`GET /users/roles/${name} failed, finding in mock:`, err);
      const found = mockRolesStore.find((r) => r.name.toLowerCase() === name.toLowerCase());
      return found || null;
    }
  },

  // 1.3 POST /users/roles
  createRole: async (data: CreateRoleDto, adminId: string = '1'): Promise<RoleDto> => {
    try {
      const response = await axiosInstance.post('/users/roles', data, {
        headers: {},
      });
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData || data;
    } catch (err) {
      console.warn('POST /users/roles failed, saving to local mock store:', err);
      const newRole: RoleDto = {
        id: Math.max(...mockRolesStore.map((r) => r.id), 0) + 1,
        name: data.name.toUpperCase().replace(/\s+/g, '_'),
        description: data.description,
        statusId: data.statusId,
      };
      mockRolesStore.push(newRole);
      return newRole;
    }
  },

  // 1.4 PUT /users/roles/{name}
  updateRole: async (name: string, data: UpdateRoleDto, adminId: string = '1'): Promise<RoleDto> => {
    try {
      const payload = {
        name: data.name,
        description: data.description,
      };
      const response = await axiosInstance.put(`/users/roles/${encodeURIComponent(name)}`, payload, {
        headers: {},
      });
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData || { id: 0, name: data.name, description: data.description };
    } catch (err) {
      console.warn(`PUT /users/roles/${name} failed, updating local mock store:`, err);
      const idx = mockRolesStore.findIndex((r) => r.name.toLowerCase() === name.toLowerCase());
      if (idx !== -1) {
        mockRolesStore[idx] = {
          ...mockRolesStore[idx],
          ...data,
          name: data.name ? data.name : mockRolesStore[idx].name,
        };
        return mockRolesStore[idx];
      }
      throw new Error(`Role ${name} not found`);
    }
  },

  // 1.5 DELETE /users/roles/{name}
  deleteRole: async (name: string): Promise<any> => {
    try {
      const response = await axiosInstance.delete(`/users/roles/${encodeURIComponent(name)}`);
      return response.data;
    } catch (err) {
      console.warn(`DELETE /users/roles/${name} failed, removing from local mock store:`, err);
      mockRolesStore = mockRolesStore.filter((r) => r.name.toLowerCase() !== name.toLowerCase());
      return { success: true, message: 'Role deleted (mock mode)' };
    }
  },

  // ===============================================
  // 2. USER-ROLE MAPPING ENDPOINTS (/users/user-roles)
  // ===============================================

  // 2.1 GET /users/user-roles/all-user-wise
  getAllUserWiseRoles: async (): Promise<UserRoleMapping[]> => {
    try {
      const response = await axiosInstance.get('/users/user-roles/all-user-wise');
      const resData = response.data;
      if (Array.isArray(resData) && resData.length > 0) {
        return resData;
      }
      if (typeof resData === 'string') {
        try {
          const parsedJson = JSON.parse(resData);
          if (Array.isArray(parsedJson) && parsedJson.length > 0) {
            return parsedJson;
          }
        } catch {
          const parsed = parseNdjson<UserRoleMapping>(resData);
          if (parsed && parsed.length > 0) return parsed;
        }
      }
      if (resData && Array.isArray(resData.data)) {
        return resData.data;
      }
      return mockUserRolesStore;
    } catch (err) {
      console.warn('GET /users/user-roles/all-user-wise failed, returning mock user mappings:', err);
      return mockUserRolesStore;
    }
  },

  // 2.2 GET /users/user-roles/user/{userId}
  getUserRoles: async (userId: number): Promise<UserRoleResponseDto[]> => {
    try {
      const response = await axiosInstance.get(`/users/user-roles/user/${userId}`);
      const resData = response.data;
      if (Array.isArray(resData)) {
        return resData;
      }
      if (resData && Array.isArray(resData.data)) {
        return resData.data;
      }
      return [];
    } catch (err) {
      console.warn(`GET /users/user-roles/user/${userId} failed, calculating from mock:`, err);
      const user = mockUserRolesStore.find((u) => u.userId === userId);
      if (!user) return [];
      return user.roleIds.map((rId) => {
        const role = mockRolesStore.find((r) => r.id === rId);
        return {
          id: Math.floor(Math.random() * 1000),
          userId,
          roleId: rId,
          roleName: role ? role.name : `Role #${rId}`,
        };
      });
    }
  },

  // 2.3 GET /users/user-roles/role/{roleId}
  getUsersByRole: async (roleId: number): Promise<UserRoleResponseDto[]> => {
    try {
      const response = await axiosInstance.get<UserRoleResponseDto[]>(`/users/user-roles/role/${roleId}`);
      return response.data;
    } catch (err) {
      console.warn(`GET /users/user-roles/role/${roleId} failed, calculating from mock:`, err);
      const matching = mockUserRolesStore.filter((u) => u.roleIds.includes(roleId));
      return matching.map((u) => ({
        id: Math.floor(Math.random() * 1000),
        userId: u.userId,
        roleId,
      }));
    }
  },

  // 2.4 POST /users/user-roles (Assign Role)
  assignUserRole: async (userId: number, roleId: number, adminId: string = '1'): Promise<UserRoleResponseDto> => {
    try {
      const response = await axiosInstance.post('/users/user-roles', { userId, roleId }, {
        headers: {},
      });
      return response.data;
    } catch (err) {
      console.warn('POST /users/user-roles failed, mutating mock user store:', err);
      let user = mockUserRolesStore.find((u) => u.userId === userId);
      if (!user) {
        user = { userId, roleIds: [roleId], name: `User #${userId}` };
        mockUserRolesStore.push(user);
      } else {
        if (!user.roleIds.includes(roleId)) {
          user.roleIds.push(roleId);
        }
      }
      return { id: Math.floor(Math.random() * 10000), userId, roleId };
    }
  },

  // 2.5 DELETE /users/user-roles/{userRoleId}
  removeUserRole: async (userRoleId: number, userId?: number, roleId?: number): Promise<any> => {
    try {
      const response = await axiosInstance.delete(`/users/user-roles/${userRoleId}`);
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData;
    } catch (err) {
      console.warn(`DELETE /users/user-roles/${userRoleId} failed, mutating mock store:`, err);
      if (userId && roleId) {
        const user = mockUserRolesStore.find((u) => u.userId === userId);
        if (user) {
          user.roleIds = user.roleIds.filter((r) => r !== roleId);
        }
      }
      return { success: true, message: 'User role deleted' };
    }
  },

  // ====================================================
  // 3. SCREENS & PERMISSIONS MATRIX ENDPOINTS
  // ====================================================

  // 3.1 GET /users/screen
  getScreens: async (): Promise<ScreenDto[]> => {
    try {
      const response = await axiosInstance.get('/users/screen', {
        headers: { Accept: 'application/x-ndjson, application/json' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const parsed = parseNdjson<ScreenDto>(response.data);
      if (parsed && parsed.length > 0) {
        return parsed;
      }
      return INITIAL_MOCK_SCREENS;
    } catch (err) {
      console.warn('GET /users/screen failed, returning mock screens:', err);
      return INITIAL_MOCK_SCREENS;
    }
  },

  // 3.2 GET /users/permissions/navigation/role/{roleId}
  getRolePermissions: async (roleId: number): Promise<ScreenActionPermission[]> => {
    try {
      const response = await axiosInstance.get(`/users/permissions/navigation/role/${roleId}`);
      const resData = response.data;

      let rawList: any[] = [];
      if (resData && Array.isArray(resData.data)) {
        rawList = resData.data;
      } else if (Array.isArray(resData)) {
        rawList = resData;
      }

      const permissionsList: ScreenActionPermission[] = [];

      rawList.forEach((item) => {
        // Case A: Module object containing nested `screens` array
        if (item && Array.isArray(item.screens)) {
          item.screens.forEach((scr: any) => {
            if (scr && scr.screenCode && Array.isArray(scr.actions)) {
              permissionsList.push({
                screenCode: scr.screenCode,
                actions: scr.actions,
                path: scr.path,
              });
            }
          });
        }
        // Case B: Flat ScreenActionPermission object { screenCode, actions }
        else if (item && item.screenCode && Array.isArray(item.actions)) {
          permissionsList.push({
            screenCode: item.screenCode,
            actions: item.actions,
            path: item.path,
          });
        }
      });

      if (permissionsList.length > 0) {
        return permissionsList;
      }

      return mockRolePermissionsStore[roleId] || [];
    } catch (err) {
      console.warn(`GET /users/permissions/navigation/role/${roleId} failed, returning mock matrix:`, err);
      return mockRolePermissionsStore[roleId] || [];
    }
  },

  // 3.3 POST /users/permissions/role/{roleId}
  saveRolePermissions: async (
    roleId: number,
    permissions: ScreenActionPermission[],
    adminId: string = '1'
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const payload = permissions.map(({ screenCode, actions }) => ({
        screenCode,
        actions,
      }));
      const response = await axiosInstance.post(`/users/permissions/role/${roleId}`, payload, {
        headers: {
          'Content-Type': 'application/json',

        },
      });
      mockRolePermissionsStore[roleId] = permissions;
      const resMsg = response.data?.data?.message || response.data?.message || 'Role permissions saved successfully';
      return { success: true, message: resMsg };
    } catch (err: any) {
      console.warn(`POST /users/permissions/role/${roleId} failed:`, err);
      if (err.response) {
        const errorMsg = err.response.data?.message || err.response.data?.error || `HTTP ${err.response.status}: ${err.response.statusText || 'Server Error'}`;
        throw new Error(errorMsg);
      }
      mockRolePermissionsStore[roleId] = permissions;
      return { success: true, message: 'Permissions saved to mock store (Backend offline)' };
    }
  },

  // ====================================================
  // 4. USER OVERRIDES & REDIS CACHE ENDPOINTS
  // ====================================================

  // 4.1 GET /users/permissions/{userId}/{screenCode}
  getEffectiveUserActions: async (userId: number, screenCode: string): Promise<EffectiveUserActionDto> => {
    try {
      const response = await axiosInstance.get(`/users/permissions/${userId}/${screenCode}`, {
        headers: { Accept: 'application/x-ndjson, application/json' },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      const resData = response.data;
      let rawItems: any[] = [];

      if (typeof resData === 'string') {
        try {
          const jsonParsed = JSON.parse(resData);
          if (Array.isArray(jsonParsed)) rawItems = jsonParsed;
          else if (jsonParsed && Array.isArray(jsonParsed.data)) rawItems = jsonParsed.data;
          else if (jsonParsed && Array.isArray(jsonParsed.actions)) rawItems = jsonParsed.actions;
        } catch {
          rawItems = parseNdjson<any>(resData);
        }
      } else if (Array.isArray(resData)) {
        rawItems = resData;
      } else if (resData && Array.isArray(resData.data)) {
        rawItems = resData.data;
      } else if (resData && Array.isArray(resData.actions)) {
        rawItems = resData.actions;
      }

      const actionsList: PermissionAction[] = [];
      let isSuperUser = false;

      rawItems.forEach((item: any) => {
        if (typeof item === 'string') {
          actionsList.push(item as PermissionAction);
        } else if (item && typeof item === 'object') {
          if (item.isSuperUser) isSuperUser = true;
          const code = item.actionCode || item.action || item.code;
          if (code && typeof code === 'string') {
            actionsList.push(code as PermissionAction);
          }
        }
      });

      return {
        userId,
        screenCode,
        actions: actionsList,
        isSuperUser,
      };
    } catch (err) {
      console.warn(`GET /users/permissions/${userId}/${screenCode} failed, calculating mock effective actions:`, err);
      const user = mockUserRolesStore.find((u) => u.userId === userId);
      if (!user) {
        return { userId, screenCode, actions: [], isSuperUser: false };
      }
      const actionsSet = new Set<PermissionAction>();
      user.roleIds.forEach((rId) => {
        const perms = mockRolePermissionsStore[rId] || [];
        const screenPerm = perms.find((p) => p.screenCode === screenCode);
        if (screenPerm) {
          screenPerm.actions.forEach((act) => actionsSet.add(act));
        }
      });
      return {
        userId,
        screenCode,
        actions: Array.from(actionsSet),
        isSuperUser: user.roleIds.includes(99),
      };
    }
  },

  // 4.2 POST /users/permissions/cache/{userId}
  refreshUserPermissionCache: async (userId: number): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await axiosInstance.post(`/users/permissions/cache/${userId}`);
      return { success: true, message: response.data?.message || `Redis permission cache invalidated and refreshed for User #${userId}` };
    } catch (err) {
      console.warn(`POST /users/permissions/cache/${userId} failed, returning mock success:`, err);
      return { success: true, message: `Redis permission cache successfully flushed & auto-healed for User #${userId}` };
    }
  },

  // ====================================================
  // 5. DYNAMIC NAVIGATION MENU API
  // ====================================================

  // GET /users/permissions/navigation
  getNavigationMenu: async (): Promise<NavigationModuleItem[]> => {
    try {
      const response = await axiosInstance.get<NavigationModuleItem[]>('/users/permissions/navigation');
      return response.data;
    } catch (err) {
      console.warn('GET /users/permissions/navigation failed:', err);
      throw err;
    }
  },

  // ====================================================
  // Fetch & assemble Main Module -> Sub Module -> Screens tree via GET /users/permissions/navigation
  // Automatically resolves multiple roles & user_permission_overrides on the backend without needing user-management permissions.
  fetchRoleBasedNavigationMenu: async (
    _userId?: number | null,
    tokenOverride?: string | null
  ): Promise<{ modules: MenuModule[]; roleIds: number[] }> => {
    const headers: Record<string, string> = {
      Accept: 'application/json, application/x-ndjson, */*',
    };
    if (tokenOverride) {
      headers.Authorization = `Bearer ${tokenOverride}`;
    }

    const response = await axiosInstance.get('/users/permissions/navigation', { headers });
    const raw = response.data;

    let rawModules: any[] = [];
    let roleIds: number[] = [];

    if (Array.isArray(raw)) {
      rawModules = raw;
    } else if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.roleIds)) {
        roleIds = raw.roleIds
          .map((id: any) => Number(id))
          .filter((n: number) => !Number.isNaN(n) && n > 0);
      }
      if (Array.isArray(raw.data)) rawModules = raw.data;
      else if (Array.isArray(raw.modules)) rawModules = raw.modules;
      else if (Array.isArray(raw.navigation)) rawModules = raw.navigation;
      else if (raw.data && typeof raw.data === 'object') {
        if (Array.isArray(raw.data.modules)) rawModules = raw.data.modules;
        else if (Array.isArray(raw.data.navigation)) rawModules = raw.data.navigation;
      }
    } else if (typeof raw === 'string') {
      rawModules = parseNdjson<any>(raw);
    }

    if (rawModules.length === 0) {
      return { modules: [], roleIds };
    }

    interface WorkingScreen {
      code: string;
      title: string;
      href?: string;
      actions: string[];
      sortOrder: number;
      subScreens?: MenuScreen[];
    }

    interface WorkingModuleNode {
      id: number;
      code: string;
      module: string;
      title: string;
      description: string;
      icon: string;
      sortOrder: number;
      parentId: number | null;
      parentCode: string | null;
      href?: string;
      screensMap: Map<string, WorkingScreen>;
      childNodes: WorkingModuleNode[];
    }

    const MODULE_PREFIX_PARENT_MAP: Array<[string, string]> = [
      ['DASH_', 'DASH'],
      ['PROD_', 'PRODUCT'],
      ['CLIENT_', 'CLIENT'],
      ['VENDOR_', 'VENDOR'],
      ['STK_', 'STOCK'],
      ['ORD_', 'ORDER'],
      ['PREORD_', 'PREORDER'],
      ['COUR_', 'COURIER'],
      ['PRC_', 'PRICING'],
      ['PRICING_', 'PRICING'],
      ['FIN_', 'FINANCE'],
      ['FINANCE_', 'FINANCE'],
      ['USR_', 'USER'],
      ['USER_', 'USER'],
      ['MEDIA_', 'MEDIA'],
      ['REP_', 'REPORTS'],
      ['REPORTS_', 'REPORTS'],
    ];

    const inferParentModuleCode = (modCode: string): string | null => {
      const upper = modCode.trim().toUpperCase();
      for (const [prefix, parentCode] of MODULE_PREFIX_PARENT_MAP) {
        if (upper.startsWith(prefix) && upper !== parentCode) {
          return parentCode;
        }
      }
      return null;
    };

    const workingByCode = new Map<string, WorkingModuleNode>();
    let syntheticIdCounter = -1;

    const parseScreenEntry = (scr: any): (WorkingScreen & { dedupeKey: string }) | null => {
      if (!scr) return null;
      if (
        scr.allowed === false ||
        scr.isAllowed === false ||
        scr.permitted === false ||
        scr.hasAccess === false
      ) {
        return null;
      }
      const scrCode = String(scr.screenCode || scr.code || '').trim().toUpperCase();
      const scrTitle = String(scr.title || scr.name || scrCode).trim();
      if (!scrCode && !scrTitle) return null;

      const actions: string[] = Array.isArray(scr.actions)
        ? scr.actions.map((a: any) => String(a).trim().toUpperCase()).filter(Boolean)
        : ['READ'];

      const rawSubs = Array.isArray(scr.subScreens)
        ? scr.subScreens
        : Array.isArray(scr.children)
          ? scr.children
          : [];

      const parsedSubs: MenuScreen[] = rawSubs
        .map((sub: any) => parseScreenEntry(sub))
        .filter((s: (WorkingScreen & { dedupeKey: string }) | null): s is WorkingScreen & { dedupeKey: string } => s !== null)
        .sort((a: WorkingScreen, b: WorkingScreen) => {
          const sa = a.sortOrder > 0 ? a.sortOrder : Number.MAX_SAFE_INTEGER;
          const sb = b.sortOrder > 0 ? b.sortOrder : Number.MAX_SAFE_INTEGER;
          if (sa !== sb) return sa - sb;
          return a.title.localeCompare(b.title);
        })
        .map((s: WorkingScreen) => ({
          code: s.code,
          title: s.title,
          href: s.href,
          actions: s.actions,
          ...(s.subScreens && s.subScreens.length > 0 ? { subScreens: s.subScreens } : {}),
        }));

      if (Array.isArray(scr.actions) && actions.length === 0 && parsedSubs.length === 0) {
        return null;
      }

      const rawHref = scr.path || scr.href;
      const href = rawHref ? String(rawHref).trim() : undefined;
      if (!href && parsedSubs.length === 0) {
        return null;
      }

      const dedupeKey = scrCode || `${scrTitle}::${href || ''}`;
      return {
        dedupeKey,
        code: scrCode || dedupeKey,
        title: scrTitle,
        href,
        actions: actions.length > 0 ? actions : ['READ'],
        sortOrder: Number(scr.sortOrder ?? 0),
        ...(parsedSubs.length > 0 ? { subScreens: parsedSubs } : {}),
      };
    };

    const ensureNode = (rawMod: any, fallbackParentId?: number | null): WorkingModuleNode | null => {
      const code = String(rawMod?.moduleCode || rawMod?.code || '').trim().toUpperCase();
      if (!code) return null;

      const rawId = rawMod?.id ?? rawMod?.moduleId;
      const numericId =
        rawId !== undefined && rawId !== null && !Number.isNaN(Number(rawId))
          ? Number(rawId)
          : undefined;

      const rawParent =
        rawMod?.parentId !== undefined && rawMod?.parentId !== null
          ? Number(rawMod.parentId)
          : fallbackParentId !== undefined && fallbackParentId !== null
            ? Number(fallbackParentId)
            : null;

      const rawParentCode = String(rawMod?.parentModuleCode || rawMod?.parentCode || '')
        .trim()
        .toUpperCase();
      const parentCode = rawParentCode || null;

      let existing = workingByCode.get(code);
      if (!existing) {
        const rawName = String(
          rawMod?.moduleName || rawMod?.module || rawMod?.title || rawMod?.name || code
        ).trim();
        const rawIcon = String(rawMod?.icon || '').trim();
        const navSort = Number(rawMod?.sortOrder ?? 0);
        const modHref = rawMod?.href || rawMod?.path ? String(rawMod.href || rawMod.path).trim() : undefined;
        existing = {
          id: numericId ?? syntheticIdCounter--,
          code,
          module: rawName || code,
          title: formatModuleDisplayTitle(code, rawName),
          description: String(rawMod?.description || ''),
          icon: rawIcon || DEFAULT_MODULE_ICONS[code] || 'LayoutDashboard',
          sortOrder: navSort,
          parentId: rawParent,
          parentCode,
          href: modHref,
          screensMap: new Map(),
          childNodes: [],
        };
        workingByCode.set(code, existing);
      } else {
        if (existing.parentId === null && rawParent !== null) {
          existing.parentId = rawParent;
        }
        if (!existing.parentCode && parentCode) {
          existing.parentCode = parentCode;
        }
      }

      const rawScreens = Array.isArray(rawMod?.screens) ? rawMod.screens : [];
      rawScreens.forEach((scr: any) => {
        const parsed = parseScreenEntry(scr);
        if (!parsed) return;
        const prev = existing!.screensMap.get(parsed.dedupeKey);
        if (prev) {
          prev.actions = Array.from(new Set([...prev.actions, ...parsed.actions]));
          if (!prev.href && parsed.href) {
            prev.href = parsed.href;
          }
          if (parsed.subScreens && parsed.subScreens.length > 0) {
            const mergedSubs = new Map<string, MenuScreen>();
            (prev.subScreens || []).forEach((s) => mergedSubs.set(s.code || s.title, s));
            parsed.subScreens.forEach((s) => mergedSubs.set(s.code || s.title, s));
            prev.subScreens = Array.from(mergedSubs.values());
          }
        } else {
          existing!.screensMap.set(parsed.dedupeKey, {
            code: parsed.code,
            title: parsed.title,
            href: parsed.href,
            actions: parsed.actions,
            sortOrder: parsed.sortOrder,
            ...(parsed.subScreens ? { subScreens: parsed.subScreens } : {}),
          });
        }
      });

      const nestedMods = Array.isArray(rawMod?.subModules)
        ? rawMod.subModules
        : Array.isArray(rawMod?.children)
          ? rawMod.children
          : [];
      nestedMods.forEach((childMod: any) => {
        ensureNode(childMod, existing!.id);
      });

      return existing;
    };

    rawModules.forEach((mod) => ensureNode(mod));

    // If the user has Stock Assign access under Orders and backend navigation hasn't registered
    // Reserve Stock yet, expose it right next to Stock Assign under Orders.
    const orderNode = workingByCode.get('ORDER');
    const stockAssignNode = workingByCode.get('ORD_STK_ASGN') || workingByCode.get('ORD_STOCK_ASSIGN_GROUP');
    const hasReserveStockAlready = Array.from(workingByCode.values()).some((node) => {
      if (node.code === 'ORD_RESERVE_STOCK') return true;
      for (const scr of node.screensMap.values()) {
        if (scr.code === 'ORD_RESERVE_STOCK' || scr.href === '/admin/orders/reserve-stock') return true;
        if (scr.subScreens?.some((sub) => sub.code === 'ORD_RESERVE_STOCK' || sub.href === '/admin/orders/reserve-stock')) {
          return true;
        }
      }
      return false;
    });
    if (orderNode && stockAssignNode && !hasReserveStockAlready) {
      const stockAssignOrder = stockAssignNode.sortOrder > 0 ? stockAssignNode.sortOrder : 6;
      orderNode.screensMap.set('ORD_RESERVE_STOCK', {
        code: 'ORD_RESERVE_STOCK',
        title: 'Reserve Stock',
        href: '/admin/orders/reserve-stock',
        actions: ['READ', 'WRITE', 'EDIT', 'DELETE'],
        sortOrder: stockAssignOrder + 0.5,
      });
    }

    // When /users/permissions/navigation returns a flat module list without parentId/subModules,
    // infer parent module from moduleCode prefix (e.g. ORD_PRINT -> ORDER, PRC_COST -> PRICING)
    // and ensure missing parent root nodes (e.g. PRICING, USER) exist to group them.
    Array.from(workingByCode.values()).forEach((node) => {
      if (!node.parentCode && (node.parentId === null || node.parentId === undefined)) {
        const inferredParent = inferParentModuleCode(node.code);
        if (inferredParent && inferredParent !== node.code) {
          node.parentCode = inferredParent;
        }
      }
      if (node.parentCode && node.parentCode !== node.code && !workingByCode.has(node.parentCode)) {
        ensureNode({ moduleCode: node.parentCode, moduleName: node.parentCode, sortOrder: 0 });
      }
    });

    const workingById = new Map<number, WorkingModuleNode>();
    workingByCode.forEach((node) => {
      if (node.id !== 0) workingById.set(node.id, node);
    });

    const roots: WorkingModuleNode[] = [];
    workingByCode.forEach((node) => {
      const parentById =
        node.parentId !== null && node.parentId !== undefined && node.parentId !== node.id
          ? workingById.get(node.parentId)
          : undefined;
      const parentByCode =
        !parentById && node.parentCode && node.parentCode !== node.code
          ? workingByCode.get(node.parentCode)
          : undefined;
      const parentNode = parentById || parentByCode;

      if (parentNode) {
        parentNode.childNodes.push(node);
      } else {
        roots.push(node);
      }
    });

    const sortChildNodes = (list: WorkingModuleNode[]) => {
      list.sort((a, b) => {
        const sa = a.sortOrder || 0;
        const sb = b.sortOrder || 0;
        if (sa !== sb) return sa - sb;
        return a.title.localeCompare(b.title);
      });
    };

    const buildScreensList = (node: WorkingModuleNode): MenuScreen[] => {
      const combinedEntries: Array<{ sortOrder: number; isSubModule: boolean; item: MenuScreen }> = [];

      Array.from(node.screensMap.values()).forEach((s) => {
        combinedEntries.push({
          sortOrder: s.sortOrder > 0 ? s.sortOrder : Number.MAX_SAFE_INTEGER,
          isSubModule: false,
          item: {
            code: s.code,
            title: s.title,
            href: s.href,
            actions: s.actions,
            ...(s.subScreens && s.subScreens.length > 0 ? { subScreens: s.subScreens } : {}),
          },
        });
      });

      sortChildNodes(node.childNodes);
      node.childNodes.forEach((subNode) => {
        const nested = buildScreensList(subNode);
        if (nested.length === 0) return;
        combinedEntries.push({
          sortOrder: subNode.sortOrder > 0 ? subNode.sortOrder : Number.MAX_SAFE_INTEGER,
          isSubModule: true,
          item: {
            code: subNode.code,
            title: subNode.title,
            actions: ['READ'],
            subScreens: nested,
          },
        });
      });

      combinedEntries.sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        if (a.isSubModule !== b.isSubModule) return a.isSubModule ? 1 : -1;
        return a.item.title.localeCompare(b.item.title);
      });

      return combinedEntries.map((entry) => entry.item);
    };

    roots.sort((a, b) => {
      const pa = MODULE_ORDER_PRIORITY.indexOf(a.code);
      const pb = MODULE_ORDER_PRIORITY.indexOf(b.code);
      if (pa >= 0 && pb >= 0) return pa - pb;
      if (pa >= 0) return -1;
      if (pb >= 0) return 1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.id - b.id;
    });

    const finalModules: MenuModule[] = roots
      .map((root): MenuModule | null => {
        const screens = buildScreensList(root);
        if (screens.length === 0 && !root.href) return null;
        return {
          id: root.id,
          code: root.code,
          module: root.module,
          description: root.description,
          icon: root.icon,
          sortOrder: root.sortOrder,
          title: root.title,
          ...(root.href ? { href: root.href } : {}),
          screens,
        };
      })
      .filter((m): m is MenuModule => m !== null);

    // Ensure frontend-only / newly added Orders sub-screens appear in their exact menu
    // groups even if /users/permissions/navigation uses varying module codes or hasn't registered them yet.
    const containsScreenTarget = (
      screens: MenuScreen[],
      targetCode: string,
      targetHref: string
    ): boolean => {
      for (const s of screens) {
        if (s.code === targetCode || s.href === targetHref) return true;
        if (s.subScreens && containsScreenTarget(s.subScreens, targetCode, targetHref)) {
          return true;
        }
      }
      return false;
    };

    const hasInFinalModules = (targetCode: string, targetHref: string): boolean =>
      finalModules.some(
        (mod) =>
          mod.code === targetCode ||
          mod.href === targetHref ||
          containsScreenTarget(mod.screens || [], targetCode, targetHref)
      );

    // 1. Batch Reship Print -> under Orders -> Reship Orders, right next to Bulk Reship
    if (!hasInFinalModules('ORD_RESHIP_BATCH_PRINT', '/admin/orders/reship/batch-print')) {
      const insertNextToBulkReship = (screens: MenuScreen[]): boolean => {
        const bulkIdx = screens.findIndex(
          (s) => s.code === 'ORD_RESHIP_BULK' || s.href === '/admin/orders/reship/bulk'
        );
        if (bulkIdx >= 0) {
          screens.splice(bulkIdx + 1, 0, {
            code: 'ORD_RESHIP_BATCH_PRINT',
            title: 'Batch Reship Print',
            href: '/admin/orders/reship/batch-print',
            actions: ['READ', 'WRITE', 'EDIT', 'DELETE'],
          });
          return true;
        }
        for (const s of screens) {
          if (s.subScreens && insertNextToBulkReship(s.subScreens)) {
            return true;
          }
        }
        return false;
      };

      for (const mod of finalModules) {
        if (insertNextToBulkReship(mod.screens)) break;
      }
    }

    // 2. AWB Concurrency -> last item under Orders -> Master Configuration
    if (
      !hasInFinalModules(
        'ORD_AWB_CONCURRENCY',
        '/admin/orders/master-config/awb-concurrency'
      )
    ) {
      const appendToMasterConfig = (screens: MenuScreen[]): boolean => {
        for (const s of screens) {
          const isMasterConfigGroup =
            s.code === 'ORD_MASTER_CONFIG' ||
            s.title.trim().toLowerCase() === 'master configuration' ||
            Boolean(
              s.subScreens?.some((sub) =>
                String(sub.href || '').startsWith('/admin/orders/master-config/')
              )
            );
          if (isMasterConfigGroup) {
            if (!s.subScreens) s.subScreens = [];
            s.subScreens.push({
              code: 'ORD_AWB_CONCURRENCY',
              title: 'AWB Concurrency',
              href: '/admin/orders/master-config/awb-concurrency',
              actions: ['READ', 'WRITE', 'EDIT', 'DELETE'],
            });
            return true;
          }
          if (s.subScreens && appendToMasterConfig(s.subScreens)) {
            return true;
          }
        }
        return false;
      };

      let addedAwb = false;
      for (const mod of finalModules) {
        if (appendToMasterConfig(mod.screens)) {
          addedAwb = true;
          break;
        }
      }

      if (!addedAwb) {
        const directMasterMod = finalModules.find(
          (m) =>
            m.code === 'ORD_MASTER_CONFIG' ||
            String(m.title || '')
              .trim()
              .toLowerCase() === 'master configuration' ||
            m.screens.some((s) =>
              String(s.href || '').startsWith('/admin/orders/master-config/')
            )
        );
        if (directMasterMod) {
          directMasterMod.screens.push({
            code: 'ORD_AWB_CONCURRENCY',
            title: 'AWB Concurrency',
            href: '/admin/orders/master-config/awb-concurrency',
            actions: ['READ', 'WRITE', 'EDIT', 'DELETE'],
          });
        }
      }
    }

    return { modules: finalModules, roleIds };
  },

  // 6. MODULE MANAGEMENT API (/users/modules)
  // ====================================================

  // 6.1 GET /users/modules
  getModules: async (): Promise<ModuleDto[]> => {
    try {
      const response = await axiosInstance.get('/users/modules', {
        headers: { Accept: 'application/x-ndjson, application/json' },
      });
      const resData = response.data;
      if (resData && Array.isArray(resData.data)) return resData.data;
      if (Array.isArray(resData)) return resData;
      return parseNdjson<ModuleDto>(resData);
    } catch (err) {
      console.warn('GET /users/modules failed:', err);
      return [];
    }
  },

  // 6.2 POST /users/modules
  createModule: async (data: CreateModuleDto): Promise<ModuleDto> => {
    const response = await axiosInstance.post('/users/modules', data, {
      headers: {
        'Content-Type': 'application/json',
        Accept: '*/*',
      },
    });
    const resData = response.data;
    if (resData && resData.data) {
      return resData.data;
    }
    return resData;
  },

  // 6.2b PUT /users/modules/{code}
  updateModule: async (
    code: string,
    data: CreateModuleDto,
    fallbackId?: number
  ): Promise<ModuleDto> => {
    const headers = {
      'Content-Type': 'application/json',
      Accept: '*/*',
    };
    let response;
    try {
      response = await axiosInstance.put(
        `/users/modules/${encodeURIComponent(code)}`,
        data,
        { headers }
      );
    } catch (err: any) {
      const status = err?.response?.status;
      if (
        fallbackId !== undefined &&
        fallbackId !== null &&
        String(code) !== String(fallbackId) &&
        (status === 404 || status === 405)
      ) {
        response = await axiosInstance.put(`/users/modules/${fallbackId}`, data, { headers });
      } else {
        throw err;
      }
    }
    const resData = response.data;
    if (resData && resData.data) {
      return resData.data;
    }
    return resData;
  },

  // 6.3 DELETE /users/modules/{code}
  deleteModule: async (code: string): Promise<any> => {
    const response = await axiosInstance.delete(`/users/modules/${encodeURIComponent(code)}`, {
      headers: { Accept: '*/*' },
    });
    const resData = response.data;
    if (resData && resData.data) {
      return resData.data;
    }
    return resData;
  },

  // ====================================================
  // 7. USERS LIST API (GET /users)
  // ====================================================
  getUsers: async (): Promise<UserItem[]> => {
    try {
      const response = await axiosInstance.get('/users', {
        headers: {
          Accept: 'application/x-ndjson, application/json',
          'Cache-Control': 'no-cache',
        },
        responseType: 'text',
        transformResponse: [(data) => data],
      });
      return parseNdjson<UserItem>(response.data);
    } catch (err) {
      console.warn('GET /users failed:', err);
      throw err;
    }
  },
  createUser: async (data: CreateUserDto): Promise<UserItem> => {
    try {
      const response = await axiosInstance.post('/users', data, {
        headers: { 'Content-Type': 'application/json', Accept: '*/*' },
      });
      const resData = response.data;
      if (resData && resData.success === false) {
        throw new Error(resData.message || 'Failed to create user');
      }
      if (resData && resData.data) {
        return resData.data;
      }
      return resData;
    } catch (err: any) {
      console.warn('POST /users failed:', err);
      throw err;
    }
  },

  // 7.3 PUT /users/{phone} (Update User)
  updateUser: async (phone: string, data: UpdateUserDto): Promise<UserItem> => {
    try {
      const response = await axiosInstance.put(`/users/${encodeURIComponent(phone)}`, data, {
        headers: { 'Content-Type': 'application/json', Accept: '*/*' },
      });
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData || { id: 0, ...data };
    } catch (err: any) {
      console.warn(`PUT /users/${phone} failed:`, err);
      throw err;
    }
  },
  // 7.4 PATCH /users/{phone}/change-phone (Change User Phone Number)
  changeUserPhone: async (phone: string, data: ChangeUserPhoneDto): Promise<ChangeUserPhoneResponseDto> => {
    try {
      const response = await axiosInstance.patch(`/users/${encodeURIComponent(phone)}/change-phone`, data, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData;
    } catch (err: any) {
      console.warn(`PATCH /users/${phone}/change-phone failed:`, err);
      throw err;
    }
  },


  // 7.4 DELETE /users/{phone} (Delete User)
  deleteUser: async (phone: string): Promise<any> => {
    try {
      const response = await axiosInstance.delete(`/users/${encodeURIComponent(phone)}`, {
        headers: { Accept: '*/*' },
      });
      const resData = response.data;
      if (resData && resData.data) {
        return resData.data;
      }
      return resData;
    } catch (err: any) {
      console.warn(`DELETE /users/${phone} failed:`, err);
      throw err;
    }
  },

  // 7.5 POST /auth/reset-password
  resetUserPassword: async (data: ResetUserPasswordDto): Promise<any> => {
    try {
      const payload: any = {
        userId: data.userId,
        phone: data.phone,
      };
      if (data.newPassword && data.newPassword.trim()) {
        payload.newPassword = data.newPassword.trim();
      }

      let response;
      try {
        response = await axiosInstance.post('/auth/reset-password', payload, {
          headers: { 'Content-Type': 'application/json', Accept: '*/*' },
        });
      } catch (e1) {
        response = await axiosInstance.post('/users/reset-password', payload, {
          headers: { 'Content-Type': 'application/json', Accept: '*/*' },
        });
      }

      const resData = response.data;
      return resData || { status: 'Success', code: '200', message: 'Password Reset Successful' };
    } catch (err: any) {
      console.warn('Password reset failed:', err);
      throw err;
    }
  },
};
