import { mockMenuData, MenuModule, MenuScreen } from './menuData';

export interface AppModuleDefinition {
  code: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
}

export interface AppScreenDefinition {
  code: string;
  title: string;
  description: string;
  moduleCode: string;
  path: string;
  componentName: string;
  sortOrder: number;
}

export const normalizeScreenPath = (path?: string | null): string => {
  if (!path) return '';
  return path.trim().replace(/\/+$/, '').toLowerCase();
};

const toComponentName = (title: string, path: string): string => {
  const cleaned = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
  if (cleaned) return `${cleaned}Page`;
  const pathCleaned = path
    .replace(/[^a-zA-Z0-9/]/g, ' ')
    .split('/')
    .filter(Boolean)
    .map((seg) => seg.charAt(0).toUpperCase() + seg.slice(1))
    .join('');
  return `${pathCleaned || 'AdminScreen'}Page`;
};

const MODULE_NAME_OVERRIDES: Record<string, { name: string; description: string }> = {
  DASH: { name: 'Dashboard', description: 'This module contains multiple dashboards' },
  PRODUCT: { name: 'Products', description: 'Product Catalog & Listings Module' },
  CLIENT: { name: 'Clients', description: 'Client Management Module' },
  VENDOR: { name: 'Supplier & Vendor', description: 'Supplier & Vendor Module' },
  STOCK: { name: 'Stock', description: 'Inventory & Stock Module' },
  ORDER: { name: 'Orders', description: 'Orders & Fulfillment Module' },
  COURIER: { name: 'Courier', description: 'Logistics & Courier Module' },
  PRICING: { name: 'Pricing', description: 'Pricing & Cost Management Module' },
  FINANCE: { name: 'Finance & Billing', description: 'Finance & Billing Module' },
  USER: { name: 'User & Security', description: 'User & Security Module' },
  MEDIA: { name: 'Media Storage', description: 'Media Storage & File Asset Module' },
  REPORTS: { name: 'Reports', description: 'Comprehensive Business Analytics & Reports' },
};

export const APP_MODULE_CATALOG: AppModuleDefinition[] = mockMenuData.map((mod: MenuModule, index: number) => {
  const override = MODULE_NAME_OVERRIDES[mod.code];
  return {
    code: mod.code,
    name: override?.name || mod.title || mod.module,
    description: override?.description || mod.description,
    icon: mod.icon || 'Folder',
    sortOrder: mod.sortOrder && mod.sortOrder > 0 ? mod.sortOrder : index + 1,
  };
});

// Disambiguate menu items that accidentally share the same `code` on different paths
const MENU_CODE_PATH_OVERRIDES: Record<string, string> = {
  '/admin/orders/awb-assign/courier-assign-batch': 'ORD_AWB_COURIER_ASSIGN_BATCH',
};

const buildMenuScreens = (): AppScreenDefinition[] => {
  const result: AppScreenDefinition[] = [];
  const seenCodes = new Set<string>();
  const seenPaths = new Set<string>();
  const sortOrderByModule: Record<string, number> = {};

  const addEntry = (entry: Omit<AppScreenDefinition, 'sortOrder'>) => {
    const normPath = normalizeScreenPath(entry.path);
    if (!normPath || seenPaths.has(normPath)) return;

    let codeUpper = (MENU_CODE_PATH_OVERRIDES[normPath] || entry.code).trim().toUpperCase();
    if (!codeUpper) return;
    if (seenCodes.has(codeUpper)) {
      let suffix = 2;
      while (seenCodes.has(`${codeUpper}_${suffix}`)) {
        suffix += 1;
      }
      codeUpper = `${codeUpper}_${suffix}`;
    }

    seenCodes.add(codeUpper);
    seenPaths.add(normPath);
    const nextOrder = (sortOrderByModule[entry.moduleCode] || 0) + 1;
    sortOrderByModule[entry.moduleCode] = nextOrder;

    result.push({
      ...entry,
      code: codeUpper,
      sortOrder: nextOrder,
    });
  };

  const walkMenuScreens = (moduleCode: string, screens?: MenuScreen[], groupPrefix?: string) => {
    if (!screens) return;
    for (const screen of screens) {
      if (screen.href) {
        addEntry({
          code: screen.code,
          title: screen.title,
          description: groupPrefix ? `${groupPrefix} — ${screen.title}` : `${screen.title} screen`,
          moduleCode,
          path: screen.href,
          componentName: toComponentName(screen.title, screen.href),
        });
      }
      if (screen.subScreens && screen.subScreens.length > 0) {
        walkMenuScreens(moduleCode, screen.subScreens, screen.title);
      }
    }
  };

  for (const mod of mockMenuData) {
    if (mod.href) {
      const baseCode =
        mod.code === 'CLIENT'
          ? 'CLIENT_PROFILE'
          : mod.code === 'VENDOR'
          ? 'VENDOR_PROFILE'
          : `${mod.code}_HOME`;
      const baseTitle =
        mod.code === 'CLIENT'
          ? 'Client Profile'
          : mod.code === 'VENDOR'
          ? 'Supplier Profile'
          : mod.title || mod.module || mod.code;
      addEntry({
        code: baseCode,
        title: baseTitle,
        description: mod.description || `${baseTitle} screen`,
        moduleCode: mod.code,
        path: mod.href,
        componentName: toComponentName(baseTitle, mod.href),
      });
    }
    walkMenuScreens(mod.code, mod.screens);
  }

  return result;
};

export const ALL_APP_SCREENS: AppScreenDefinition[] = buildMenuScreens();
export const MENU_SCREENS: AppScreenDefinition[] = ALL_APP_SCREENS;
