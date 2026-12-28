// Mock menu data based on API format
export interface MenuAction {
  code: string;
}

export interface MenuScreen {
  code: string;
  title: string;
  href?: string;
  actions: string[];
  icon?: string;
  allowedUserIds?: number[];
  subScreens?: MenuScreen[];
}

export interface MenuModule {
  id: number;
  code: string;
  module: string;
  description: string;
  icon?: string | null;
  sortOrder: number;
  title?: string;
  screens: MenuScreen[];
  href?: string;
}

export const mockMenuData: MenuModule[] = [
//   {
//     id: 1,
//     code: 'DASH',
//     module: 'Dashboard',
//     description: 'This module contains multiple dashoards',
//     icon: 'LayoutDashboard',
//     sortOrder: 0,
//     title: 'Dashboard',
//     screens: [
//       {
//         code: 'DASH_OPS',
//         title: 'Operations Dashboard',
//         href: '/admin/dashboard/operations',
//         actions: ['READ'],
//       },
//       // {
//       //   code: 'DASH_SSE',
//       //   title: 'SSE Dashboard Preview',
//       //   href: '/preview_sse_dashboard.html?token=erp-init-2025',
//       //   actions: ['READ'],
//       // },
//       // { code: 'DASH_ACC', title: 'Accounts Dashboard', href: '/admin/dashboard/accounts', actions: ['READ'] },
//       // { code: 'DASH_OWN', title: 'Owner Dashboard', href: '/admin/dashboard/owner', actions: ['READ'] },
//     ],
//   },
//   {
//     id: 3,
//     code: 'PRODUCT',
//     module: 'PROD_MOD',
//     description: 'Product Catalog Module',
//     icon: 'Package',
//     sortOrder: 0,
//     title: 'Products',
//     screens: [
//       { code: 'PROD', title: 'Products', href: '/admin/products/list', actions: ['READ', 'WRITE'] },
//       {
//         code: 'EXPLORER',
//         title: 'Media Explorer',
//         href: '/admin/products/explorer',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'PCAT',
//         title: 'Product Category',
//         href: '/admin/products/category',
//         actions: ['READ', 'WRITE'],
//       },
//       { code: 'BRAND', title: 'Brand', href: '/admin/products/brand', actions: ['READ', 'WRITE'] },
//       {
//         code: 'CSHAR',
//         title: 'Client Share',
//         href: '/admin/products/client-share',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COSHAR',
//         title: 'Supplier Share',
//         href: '/admin/products/courier-share',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'MASTERS',
//         title: 'Masters',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'M_GST_HSN',
//             title: 'HSN/SAC GST Portal',
//             href: '/admin/products/masters/gst-hsn',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_HSN',
//             title: 'HSN CODE',
//             href: '/admin/products/masters/hsn',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_COLOR',
//             title: 'Color',
//             href: '/admin/products/masters/color',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_EDITION',
//             title: 'Edition',
//             href: '/admin/products/masters/edition',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_GENDER',
//             title: 'Gender',
//             href: '/admin/products/masters/gender',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_PROD_TYPE',
//             title: 'Product Type',
//             href: '/admin/products/masters/product-type',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_MATERIAL',
//             title: 'Material',
//             href: '/admin/products/masters/material',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_PATTERN',
//             title: 'Pattern Finish',
//             href: '/admin/products/masters/pattern-finish',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_SHIPMODE',
//             title: 'Shipmode',
//             href: '/admin/products/masters/shipmode',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_HANDLING',
//             title: 'Handling Type',
//             href: '/admin/products/masters/handling-type',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_PRICE',
//             title: 'Price Type',
//             href: '/admin/products/masters/price-type',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_WARRANTY',
//             title: 'Warranty Type',
//             href: '/admin/products/masters/warranty-type',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'M_UOM',
//             title: 'UOM',
//             href: '/admin/products/masters/uom',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//     ],
//   },
//   {
//     id: 6,
//     code: 'CLIENT',
//     module: 'CLIENT_MOD',
//     description: 'Client Management Module',
//     icon: 'Users',
//     sortOrder: 0,
//     title: 'Clients',
//     href: '/admin/clients/profile',
//     screens: [],
//   },
//   {
//     id: 7,
//     code: 'VENDOR',
//     module: 'VENDOR_MOD',
//     description: 'Supplier & Vendor Module',
//     icon: 'Truck',
//     sortOrder: 0,
//     title: 'Supplier',
//     href: '/admin/suppliers/profile',
//     screens: [],
//   },
//   {
//     id: 4,
//     code: 'STOCK',
//     module: 'STOCK_MOD',
//     description: 'Inventory & Stock Module',
//     icon: 'Boxes',
//     sortOrder: 0,
//     title: 'Stock',
//     screens: [
//       {
//         code: 'STK_PROD_REL',
//         title: 'Product Relations',
//         href: '/admin/stock/product-relations',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_ALT_PROD',
//         title: 'Alternate Products',
//         href: '/admin/stock/alternate-products',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_PROD_CONFIG',
//         title: 'Product Config',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'STK_PACK_QTY',
//             title: 'Product Pack Quantity',
//             href: '/admin/stock/product-config/pack-quantity',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_MEASUREMENTS',
//             title: 'Product Measurements',
//             href: '/admin/stock/product-config/measurements',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'STK_PO',
//         title: 'Purchase Orders',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'STK_PO_LIST',
//             title: 'Purchase Order',
//             href: '/admin/stock/purchase-orders/list',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_PO_AUTO',
//             title: 'Auto-PO Config & Trigger',
//             href: '/admin/stock/purchase-orders/auto-config',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'STK_REC',
//         title: 'Receive Stock',
//         href: '/admin/stock/receive',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_TRANS',
//         title: 'Transfer',
//         href: '/admin/stock/transfer',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_DMG_DEF',
//         title: 'Damaged & Defective',
//         href: '/admin/stock/damaged-defective',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_ADJ',
//         title: 'Adjust Stock',
//         href: '/admin/stock/adjust',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_SURPLUS',
//         title: 'Surplus Stock',
//         href: '/admin/stock/surplus',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_CHECK',
//         title: 'Check Stock',
//         href: '/admin/stock/check',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_TAKING',
//         title: 'Stock Taking',
//         href: '/admin/stock/stocktaking',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'STK_REPORTS',
//         title: 'Stock Reports',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'STK_REP_CURR',
//             title: 'Current Stock Status',
//             href: '/admin/stock/reports/current-status',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_HIST',
//             title: 'Historic Stock Status',
//             href: '/admin/stock/reports/historic-status',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_LEDG',
//             title: 'Stock Ledger',
//             href: '/admin/stock/reports/ledger',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_MOVE',
//             title: 'Stock Movement Audit',
//             href: '/admin/stock/reports/movement-audit',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_STAG',
//             title: 'Stagnant Stock Report',
//             href: '/admin/stock/reports/stagnant',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_SLOW',
//             title: 'Slow Moving Stock Report',
//             href: '/admin/stock/reports/slow-moving',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_ADD',
//             title: 'Addition Report',
//             href: '/admin/stock/reports/additions',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_ADJ',
//             title: 'Adjustment Report',
//             href: '/admin/stock/reports/adjustments',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_INV',
//             title: 'Supplier Invoice Report',
//             href: '/admin/stock/reports/supplier-invoices',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_REP_ADHC',
//             title: 'Ad-hoc Report',
//             href: '/admin/stock/reports/adhoc',
//             actions: ['READ', 'WRITE'],
//           },
//           // { code: 'STK_REP_EXP', title: 'Export Job Status & Download Tracking', href: '/admin/stock/reports/export-jobs', actions: ['READ', 'WRITE'] },
//         ],
//       },
//       {
//         code: 'STK_MASTER',
//         title: 'Master',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'STK_M_WH',
//             title: 'Warehouse Setup',
//             href: '/admin/stock/master/warehouse',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'STK_M_LOC',
//             title: 'Inventory Storage Locations',
//             href: '/admin/stock/master/locations',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//     ],
//   },
//   {
//     id: 2,
//     code: 'ORDER',
//     module: 'ORDER_MOD',
//     description: 'Orders & Fulfillment Module',
//     icon: 'ShoppingCart',
//     sortOrder: 0,
//     title: 'Orders',
//     screens: [
//       {
//         code: 'ORD_BATCH',
//         title: 'Batch Orders',
//         href: '/admin/orders/batch-orders',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_MANAGE_EXTERNAL',
//         title: 'Manage External',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_EXT_SUPPLY',
//             title: 'External Supply',
//             href: '/admin/orders/external-management/supplier',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_MKT_DIRECT',
//             title: 'Marketplace Direct',
//             href: '/admin/orders/external-management/marketplace',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_EASYREWARDZ_UPLOAD',
//         title: 'Easyrewardz Upload',
//         href: '/admin/orders/easyrewardz-upload',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_ADHOC_MGMT',
//         title: 'Ad-hoc Management',
//         href: '/admin/orders/adhoc-management',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_PREORDER_MGMT',
//         title: 'Pre-Order Management',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_PRE_CONVERT',
//             title: 'Convert to Pre-Order',
//             href: '/admin/orders/pre-order/convert',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRE_ACTIVE',
//             title: 'Active Pre-Order Queue',
//             href: '/admin/orders/pre-order/active-queue',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRE_AUDIT',
//             title: 'Pre-Order Audit & History',
//             href: '/admin/orders/pre-order/audit-history',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRE_RELEASE',
//             title: 'Pre-Order Release',
//             href: '/admin/orders/pre-order/release',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_STOCK_ASSIGN_GROUP',
//         title: 'Stock Assign',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_MANUAL_STOCK_ASSIGN',
//             title: 'Manual Stock Assign',
//             href: '/admin/orders/manual-stock-assignment',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_STOCK_ASSIGN',
//             title: 'Stock Assignment',
//             href: '/admin/orders/stock-assignment',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_RESERVE_STOCK',
//         title: 'Reserve Stock',
//         href: '/admin/orders/reserve-stock',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_COURIER_ASSIGN_GROUP',
//         title: 'Courier Assignment',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_COURIER_ASSIGN_BATCH',
//             title: 'Assign Batch',
//             href: '/admin/orders/courier-assignment',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_MANUAL_COURIER_ASSIGN',
//             title: 'Manual Assign',
//             href: '/admin/orders/manual-courier-assignment',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_UPLOAD_COURIER_ASSIGN',
//             title: 'Upload Courier Assign',
//             href: '/admin/orders/upload-courier-assignment',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_AWB_ASSIGN_GROUP',
//         title: 'AWB Assign',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_SHARE_TO_COURIER',
//             title: 'Share to Courier',
//             href: '/admin/orders/awb-assign/share-to-courier',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_COURIER_ASSIGN_BATCH',
//             title: 'Courier Assign Batch',
//             href: '/admin/orders/awb-assign/courier-assign-batch',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_COURIER_BATCH_UPLOAD',
//             title: 'Courier Batch Upload',
//             href: '/admin/orders/awb-assign/courier-batch-upload',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_INVOICE_LIST_GROUP',
//         title: 'Invoice List',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_INVOICE_DOWNLOAD_LIST',
//             title: 'Download List',
//             href: '/admin/orders/invoice-list/download-list',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_INVOICE_LIST_REPORT',
//             title: 'List Report',
//             href: '/admin/orders/invoice-list/list-report',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_PRINT_GROUP',
//         title: 'Print',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_PRINT_INVOICE',
//             title: 'Group Print',
//             href: '/admin/orders/print/print-invoice',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRINT_CLIENT_SHIPMODE',
//             title: 'Client & Ship Mode',
//             href: '/admin/orders/print/client-shipmode',
//             actions: ['READ', 'WRITE'],
//           },
//           // {
//           //   code: 'ORD_PRINT_BATCH',
//           //   title: 'Batch Print',
//           //   href: '/admin/orders/print/batch-print',
//           //   actions: ['READ', 'WRITE'],
//           // },
//           {
//             code: 'ORD_PRINT_WAREHOUSE_DISPATCH',
//             title: 'Warehouse Dispatch',
//             href: '/admin/orders/print/warehouse-dispatch',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRINT_SINGLE_ORDER',
//             title: 'Single Order Print',
//             href: '/admin/orders/print/single-order',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_REPRINT_GROUP',
//         title: 'RePrint',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_REPRINT_INVOICE',
//             title: 'Reprint Invoice',
//             href: '/admin/orders/print/reprint-invoice',
//             allowedUserIds: [19, 1, 39, 38],
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_BATCH_REPRINT_INVOICE',
//             title: 'Batch Reprint',
//             href: '/admin/orders/print/batch-reprint',
//             allowedUserIds: [19, 1, 39, 38],
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_CUSTOMER_INVOICE',
//             title: 'Customer Invoice',
//             href: '/admin/orders/print/customer-invoice',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_PRE_SHORTAGE',
//         title: 'Record Warehouse Shortage',
//         href: '/admin/orders/pre-order/shortage',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_OUTSCAN_GROUP',
//         title: 'Outscan',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_OUTSCAN_SCAN',
//             title: 'Scan for Outscan',
//             href: '/admin/orders/outscan/scan',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_OUTSCAN_UPLOAD',
//             title: 'Outscan upload',
//             href: '/admin/orders/outscan/upload',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_OUTSCAN_BATCH',
//             title: 'Outscan Batch',
//             href: '/admin/orders/outscan/batch',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_COURIER_MANIFEST',
//         title: 'Courier Manifest',
//         href: '/admin/orders/outscan/manifest',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_RANDOM_OUTSCAN_GROUP',
//         title: 'Random Outscan',
//         actions: ['READ'],
//         subScreens: [
//           {
//             code: 'ORD_RANDOM_OUTSCAN_SCAN',
//             title: 'Random Outscan',
//             href: '/admin/orders/random-outscan/scan',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RANDOM_OUTSCAN_REPORT',
//             title: 'Random Outscan Report',
//             href: '/admin/orders/random-outscan/report',
//             actions: ['READ', 'EXPORT'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_DELIVERY_GROUP',
//         title: 'Delivery',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_DELIVERY_UPDATE',
//             title: 'Delivery Update',
//             href: '/admin/orders/delivery/update',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_DELIVERY_UPLOAD',
//             title: 'Delivery Upload',
//             href: '/admin/orders/delivery/upload',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_UPDATE_STATUS',
//         title: 'Update Status',
//         actions: ['READ', 'WRITE', 'EXPORT'],
//         subScreens: [
//           {
//             code: 'ORD_API_STATUS_UPDATE',
//             title: 'Api Status Update',
//             href: '/admin/orders/update-status/api-status-update',
//             actions: ['READ', 'WRITE', 'EXPORT'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_COURIER_LOST',
//         title: 'Courier Lost',
//         href: '/admin/orders/courier-lost',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_EXPECTED_RETURN_GROUP',
//         title: 'Expected Return',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_EXPECTED_RETURN_SINGLE',
//             title: 'Expected Return',
//             href: '/admin/orders/expected-return',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_EXPECTED_RETURN_BULK',
//             title: 'Expected Return Bulk',
//             href: '/admin/orders/expected-return/bulk',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_RESHIP',
//         title: 'Reship Orders',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_RESHIP_CONSOLE',
//             title: 'Reship',
//             href: '/admin/orders/reship',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RESHIP_BULK',
//             title: 'Bulk Reship',
//             href: '/admin/orders/reship/bulk',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RESHIP_BATCH_PRINT',
//             title: 'Batch Reship Print',
//             href: '/admin/orders/reship/batch-print',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_REVERSE_PICKUP',
//         title: 'Reverse Pickup',
//         href: '/admin/orders/reverse-pickup',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_HOLD_CONSOLE',
//         title: 'Hold / Unhold',
//         href: '/admin/orders/hold-unhold',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_CANCEL_CONSOLE',
//         title: 'Cancellation',
//         href: '/admin/orders/cancellation',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_RTO',
//         title: 'Return Update',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_RTO_INTAKE',
//             title: 'Courier Return Intake',
//             href: '/admin/orders/rto/return-intake',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RTO_CLAIMS',
//             title: 'Courier Claims Ledger',
//             href: '/admin/orders/rto/claims-ledger',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_RELEASE_STOCK',
//         title: 'Release Stock',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_RELEASE_STOCK_STANDARD',
//             title: 'Standard Release',
//             href: '/admin/orders/release-stock/standard',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RELEASE_STOCK_EXTERNAL',
//             title: 'External Supplier Release',
//             href: '/admin/orders/release-stock/external-supplier',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_RELEASE_STOCK_ECOMMERCE',
//             title: 'Ecommerce Release',
//             href: '/admin/orders/release-stock/ecommerce-direct',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_RELEASE_COURIER',
//         title: 'Release Courier',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_REL_COUR_STANDARD',
//             title: 'Release Courier',
//             href: '/admin/orders/release-courier/standard',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REL_COUR_ESCALATED',
//             title: 'Escalated Release',
//             href: '/admin/orders/release-courier/escalated',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       /*
//       {
//         code: 'RETURNS_MANAGEMENT_MOD',
//         title: 'Returns & Reverse',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'RET_DESK_INTAKE',
//             title: 'Return Intake Desk',
//             href: '/admin/orders/rto/return-intake',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'RET_DAMAGED_REGISTER',
//             title: 'Damaged Returns Register',
//             href: '/admin/orders/returns/damaged-register',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       */
//       {
//         code: 'ORD_BATCHES_HISTORY',
//         title: 'Batches History',
//         href: '/admin/orders/print/batches-history',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_ORDER_DETAILS',
//         title: 'Order Details',
//         href: '/admin/orders/order-details',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_ALT_STOCK_ASSIGN',
//         title: 'Alternate Stock Assign',
//         href: '/admin/orders/alternate-stock-assign',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_EASYREWARDZ_PHONE_UPLOAD',
//         title: 'Easy Rewards Phone Number Upload',
//         href: '/admin/orders/easyrewardz-phone-upload',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'ORD_REPORTS',
//         title: 'Reports',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_REP_HEADER_ORDERS',
//             title: 'Header Order Report',
//             href: '/admin/orders/reports/header-orders',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_EASYREWARDZ_UPLOAD',
//             title: 'Easyrewardz Upload Report',
//             href: '/admin/orders/reports/easyrewardz-upload',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REP_DETAIL',
//             title: 'Batch Order File',
//             href: '/admin/orders/reports/order-detail',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REP_STATUS_CHECK',
//             title: 'Status Check Report',
//             href: '/admin/orders/reports/status-check',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REP_STATUS_CHECK_BATCH',
//             title: 'Status Check Batch',
//             href: '/admin/orders/reports/status-check-batch',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_AWB_BATCH_JOBS',
//             title: 'AWB Batch Jobs',
//             href: '/admin/orders/reports/awb-batch-jobs',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_COURIER_API_LOG',
//             title: 'Courier API and Log Report',
//             href: '/admin/orders/reports/courier-api-log',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REP_WAREHOUSE_PICKING',
//             title: 'Warehouse Picking Report',
//             href: '/admin/orders/reports/warehouse-picking',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_REP_ZILLION_ORDERS',
//             title: 'Zillion Orders',
//             href: '/admin/orders/reports/zillion-orders',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_HOLD_UNHOLD',
//             title: 'Hold UnHold Report',
//             href: '/admin/orders/reports/hold-unhold',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_CANCELLED_ORDERS',
//             title: 'Cancelled Orders',
//             href: '/admin/orders/reports/cancelled-orders',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_ALTERNATE_ORDERS',
//             title: 'Alternate Report',
//             href: '/admin/orders/reports/alternate-report',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_PREORDER',
//             title: 'Preorder Report',
//             href: '/admin/orders/reports/preorder-report',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_DELIVERY',
//             title: 'Delivery Report',
//             href: '/admin/orders/reports/delivery-report',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_RESHIP',
//             title: 'Reship Report',
//             href: '/admin/orders/reports/reship-report',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_REVERSE_PICKUP',
//             title: 'Reverse Pickup',
//             href: '/admin/orders/reports/reverse-pickup',
//             actions: ['READ', 'EXPORT'],
//           },
//           {
//             code: 'ORD_REP_RETURNED',
//             title: 'Returned Report',
//             href: '/admin/orders/reports/returned-report',
//             actions: ['READ', 'EXPORT'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_MASTER_CONFIG',
//         title: 'Master Configuration',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_COL_MAP',
//             title: 'Client Column Mapping',
//             href: '/admin/orders/master-config/column-mapping',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PINCODE_REG',
//             title: 'Pincode Registry',
//             href: '/admin/orders/master-config/pincode-registry',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_CUST_BLACKLIST',
//             title: 'Customer Blacklist Setup',
//             href: '/admin/orders/master-config/customer-blacklist',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_MASTER_LOOKUPS',
//             title: 'Master Code Lookups',
//             href: '/admin/orders/master-config/master-lookups',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_INVOICE_GROUP',
//             title: 'Invoice Group',
//             href: '/admin/orders/master-config/invoice-group',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_NEW_INVOICE_GROUP',
//             title: 'New Invoice Group',
//             href: '/admin/orders/master-config/new-invoice-group',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_PRE_M_SHORTAGE_REASONS',
//             title: 'Pre-Order Shortage Reasons',
//             href: '/admin/orders/pre-order/master/shortage-reasons',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_DISPATCH_CONFIG',
//             title: 'Dispatch Config',
//             href: '/admin/orders/print/dispatch-config',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_INVOICE_PRINT_CONFIG',
//             title: 'Invoice Print Config',
//             href: '/admin/orders/master-config/invoice-print-config',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'ORD_AWB_CONCURRENCY',
//             title: 'AWB Concurrency',
//             href: '/admin/orders/master-config/awb-concurrency',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_PROD_CONFIG',
//         title: 'Product Configuration',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_SPLIT_SURFACE_CONFIG',
//             title: 'Split & Surface Config',
//             href: '/admin/orders/product-config/split-surface',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'ORD_DYSON_UPLOAD',
//         title: 'Dyson Order Upload',
//         href: '/admin/orders/dyson-order-upload',
//         actions: ['READ', 'WRITE', 'EDIT', 'DELETE', 'EXPORT'],
//       },
//     ],
//   },
//   /*
//   {
//     id: 11,
//     code: 'PREORDER',
//     module: 'PREORDER_MOD',
//     description: 'Pre-Order Management Module',
//     icon: 'Clock',
//     sortOrder: 0,
//     title: 'Pre-Order Management',
//     screens: [
//       {
//         code: 'ORD_PRE_CONVERT',
//         title: 'Convert to Pre-Order',
//         href: '/admin/orders/pre-order/convert',
//         actions: ['READ', 'WRITE']
//       },
//       {
//         code: 'ORD_PRE_SHORTAGE',
//         title: 'Record Warehouse Shortage',
//         href: '/admin/orders/pre-order/shortage',
//         actions: ['READ', 'WRITE']
//       },
//       {
//         code: 'ORD_PRE_ACTIVE',
//         title: 'Active Pre-Order Queue',
//         href: '/admin/orders/pre-order/active-queue',
//         actions: ['READ', 'WRITE']
//       },
//       {
//         code: 'ORD_PRE_AUDIT',
//         title: 'Pre-Order Audit & History',
//         href: '/admin/orders/pre-order/audit-history',
//         actions: ['READ', 'WRITE']
//       },
//       {
//         code: 'ORD_PRE_RELEASE',
//         title: 'Pre-Order Release',
//         href: '/admin/orders/pre-order/release',
//         actions: ['READ', 'WRITE']
//       },
//       {
//         code: 'ORD_PRE_MASTER',
//         title: 'Master',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'ORD_PRE_M_SHORTAGE_REASONS',
//             title: 'Pre-Order Shortage Reasons',
//             href: '/admin/orders/pre-order/master/shortage-reasons',
//             actions: ['READ', 'WRITE']
//           }
//         ]
//       }
//     ]
//   },
//   */
//   {
//     id: 5,
//     code: 'COURIER',
//     module: 'COURIER_MOD',
//     description: 'Logistics & Courier Module',
//     icon: 'Truck',
//     sortOrder: 0,
//     title: 'Courier',
//     screens: [
//       {
//         code: 'COUR_PARTNER',
//         title: 'Courier Partner Management',
//         href: '/admin/courier/partners',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_PINCODE_REPORT',
//         title: 'Serviceable Pincode Report',
//         href: '/admin/courier/serviceable-pincode-report',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_PINCODE_BLOCK',
//         title: 'Bulk Pincode Block Control',
//         href: '/admin/courier/pincode-block',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_EXCLUSIONS',
//         title: 'Client & Product Exclusions',
//         href: '/admin/courier/exclusions',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_ACTUALS',
//         title: 'Courier Actuals',
//         href: '/admin/courier/actuals',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_PROPOSED_AVG',
//         title: 'Proposed Average Prices',
//         href: '/admin/courier/proposed-average-prices',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'COUR_PRE_AWB_MASTER',
//         title: 'Pre Allotted AWB',
//         href: '/admin/orders/master-config/pre-awb-master',
//         actions: ['READ', 'WRITE'],
//       },
//     ],
//   },
//   {
//     id: 12,
//     code: 'PRICING',
//     module: 'PRICING_MOD',
//     description: 'Pricing & Cost Management Module',
//     icon: 'DollarSign',
//     sortOrder: 0,
//     title: 'Pricing',
//     screens: [
//       {
//         code: 'PRICING_COST_GROUP',
//         title: 'Cost Price',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'PRICING_COST_CATALOG',
//             title: 'Product Cost Catalog',
//             href: '/admin/pricing/cost-price/catalog',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'PRICING_COST_SUPPLIER',
//             title: 'Supplier Contracts',
//             href: '/admin/pricing/cost-price/supplier-contracts',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'PRICING_COURIER_GROUP',
//         title: 'Courier Price',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'PRICING_COURIER_BILLS',
//             title: 'Carrier Bill Ingestion',
//             href: '/admin/pricing/courier-price/carrier-bills',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'PRICING_COURIER_DERIVED',
//             title: 'Derived Pricing (IQR)',
//             href: '/admin/pricing/courier-price/derived-pricing',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'PRICING_SALES_GROUP',
//         title: 'Sales Prices',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'PRICING_SALES_CLIENT',
//             title: 'Client Catalog Pricing',
//             href: '/admin/pricing/sales-prices/client-catalog',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'PRICING_SALES_ORDERS',
//             title: 'Order Sales Adjustments',
//             href: '/admin/pricing/sales-prices/order-adjustments',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//     ],
//   },
//   {
//     id: 8,
//     code: 'FINANCE',
//     module: 'FINANCE_MOD',
//     description: 'Finance & Billing Module',
//     icon: 'BarChart3',
//     sortOrder: 0,
//     title: 'Finance & Billing',
//     screens: [],
//   },
//   {
//     id: 9,
//     code: 'USER',
//     module: 'USER_MOD',
//     description: 'User & Security Module',
//     icon: 'User',
//     sortOrder: 0,
//     title: 'User & Security',
//     screens: [
//       {
//         code: 'USER_CONFIG_GROUP',
//         title: 'Users Config',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'USER_CONFIG_USERS',
//             title: 'Users',
//             href: '/admin/user/users',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//       {
//         code: 'USER_ROLES_GROUP',
//         title: 'Roles & Permissions',
//         actions: ['READ', 'WRITE'],
//         subScreens: [
//           {
//             code: 'USER_ROLES_HUB',
//             title: 'Security Hub Overview',
//             href: '/admin/user/roles',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'USER_ROLES_LIST',
//             title: 'Role Management',
//             href: '/admin/user/roles/list',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'USER_ROLE_MAPPINGS',
//             title: 'User-Role Mappings',
//             href: '/admin/user/roles/user-roles',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'USER_PERM_MATRIX',
//             title: 'Permission Matrix',
//             href: '/admin/user/roles/matrix',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'USER_SCREENS',
//             title: 'Screens Catalog',
//             href: '/admin/user/roles/screens',
//             actions: ['READ', 'WRITE'],
//           },
//           {
//             code: 'USER_OVERRIDES_CACHE',
//             title: 'Overrides & Redis Cache',
//             href: '/admin/user/permissions/overrides',
//             actions: ['READ', 'WRITE'],
//           },
//         ],
//       },
//     ],
//   },
//   {
//     id: 10,
//     code: 'MEDIA',
//     module: 'MEDIA_MOD',
//     description: 'Media Storage & File Asset Module',
//     icon: 'Boxes',
//     sortOrder: 0,
//     title: 'Media Storage',
//     screens: [],
//   },
//   {
//     id: 11,
//     code: 'REPORTS',
//     module: 'REPORTS_MOD',
//     description: 'System Analytics and Operational Reports',
//     icon: 'BarChart3',
//     sortOrder: 0,
//     title: 'Reports',
//     screens: [
//       {
//         code: 'REPORT_STAGNANT_INVENTORY',
//         title: 'Stagnant Inventory',
//         href: '/admin/reports/stagnant-inventory',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_SLOW_MOVING_INVENTORY',
//         title: 'Slow Moving Inventory',
//         href: '/admin/reports/slow-moving-inventory',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_FIRST_DAY_DISPATCH',
//         title: 'First Day Dispatch',
//         href: '/admin/reports/first-day-dispatch',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_N_DAY_DISPATCH',
//         title: 'N-Day Dispatch Performance',
//         href: '/admin/reports/n-day-dispatch',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_COHORT_DISPATCH',
//         title: 'Cohort Dispatch Speed',
//         href: '/admin/reports/cohort-dispatch',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_DELIVERY_SPEED',
//         title: 'Delivery Speed Performance',
//         href: '/admin/reports/delivery-speed',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_LOYALTY_60DAY_TREND',
//         title: 'Loylty 60-Day Program Trend',
//         href: '/admin/reports/loylty-60day-trend',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_INDIVIDUAL_ORDER_PNL',
//         title: 'Individual Order P&L',
//         href: '/admin/reports/individual-order-pnl',
//         actions: ['READ', 'WRITE'],
//       },
//       {
//         code: 'REPORT_PRODUCT_CLIENT_MATRIX_EXCEL',
//         title: 'Product-Client Matrix Excel',
//         href: '/admin/reports/product-client-matrix-excel',
//         actions: ['READ', 'WRITE'],
//       },
//     ],
//   },
];

/**
 * Safely resolve the logged-in user's numeric ID from profile state, JWT claims, or localStorage.
 * Returns null if unknown so restricted menu items stay hidden by default.
 */
export const getLoggedInUserId = (
  profileId?: number | string | null,
  tokenOverride?: string | null
): number | null => {
  if (profileId !== undefined && profileId !== null && String(profileId).trim() !== '') {
    const parsed = Number(profileId);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  if (typeof window === 'undefined') return null;

  const storedId = localStorage.getItem('userId') || localStorage.getItem('user_id');
  if (storedId && !Number.isNaN(Number(storedId))) {
    const parsed = Number(storedId);
    if (parsed > 0) return parsed;
  }

  try {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      const rawId = parsedUser?.id ?? parsedUser?.userId;
      if (rawId !== undefined && rawId !== null && !Number.isNaN(Number(rawId))) {
        const parsed = Number(rawId);
        if (parsed > 0) return parsed;
      }
    }
  } catch {
    // Ignore invalid JSON in localStorage.user
  }

  try {
    const token = tokenOverride || localStorage.getItem('accessToken');
    if (token && token.includes('.')) {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const decoded = JSON.parse(atob(padded));
      const claimId = decoded?.userId ?? decoded?.id ?? decoded?.sub;
      if (claimId !== undefined && claimId !== null && !Number.isNaN(Number(claimId))) {
        const parsed = Number(claimId);
        if (parsed > 0) return parsed;
      }
    }
  } catch {
    // Ignore JWT decode failures
  }

  return null;
};

const filterScreensForUser = (
  screens: MenuScreen[],
  userId: number | null
): MenuScreen[] => {
  const result: MenuScreen[] = [];
  for (const screen of screens) {
    if (screen.allowedUserIds && screen.allowedUserIds.length > 0) {
      if (userId === null || !screen.allowedUserIds.includes(userId)) {
        continue;
      }
    }
    if (screen.subScreens && screen.subScreens.length > 0) {
      const filteredSubs = filterScreensForUser(screen.subScreens, userId);
      if (filteredSubs.length === 0 && !screen.href) {
        continue;
      }
      result.push({ ...screen, subScreens: filteredSubs });
    } else {
      result.push(screen);
    }
  }
  return result;
};

export const filterMenuModulesForUser = (
  modules: MenuModule[],
  userId: number | null
): MenuModule[] => {
  return modules.map((mod) => ({
    ...mod,
    screens: filterScreensForUser(mod.screens || [], userId),
  }));
};

export const DEFAULT_MODULE_ICONS: Record<string, string> = {
  DASH: 'LayoutDashboard',
  PRODUCT: 'Package',
  CLIENT: 'Users',
  VENDOR: 'Truck',
  STOCK: 'Boxes',
  ORDER: 'ShoppingCart',
  PREORDER: 'Clock',
  COURIER: 'Truck',
  PRICING: 'DollarSign',
  FINANCE: 'BarChart3',
  USER: 'User',
  MEDIA: 'Boxes',
  REPORTS: 'BarChart3',
};

export const MODULE_TITLE_OVERRIDES: Record<string, string> = {
  DASH: 'Dashboard',
  PRODUCT: 'Products',
  CLIENT: 'Clients',
  VENDOR: 'Supplier',
  STOCK: 'Stock',
  ORDER: 'Orders',
  PREORDER: 'Pre-Order Management',
  COURIER: 'Courier',
  PRICING: 'Pricing',
  FINANCE: 'Finance & Billing',
  USER: 'User & Security',
  MEDIA: 'Media Storage',
  REPORTS: 'Reports',
};

export const MODULE_ORDER_PRIORITY: string[] = [
  'DASH',
  'PRODUCT',
  'CLIENT',
  'VENDOR',
  'STOCK',
  'ORDER',
  'PREORDER',
  'COURIER',
  'PRICING',
  'FINANCE',
  'USER',
  'MEDIA',
  'REPORTS',
];

export const formatModuleDisplayTitle = (code?: string | null, rawName?: string | null): string => {
  const normCode = String(code || '').trim().toUpperCase();
  const cleanName = String(rawName || '').trim();
  if (normCode && MODULE_TITLE_OVERRIDES[normCode]) {
    return MODULE_TITLE_OVERRIDES[normCode];
  }
  if (cleanName) return cleanName;
  return normCode || 'Module';
};

export const getJwtRoleNames = (tokenOverride?: string | null): string[] => {
  if (typeof window === 'undefined' && !tokenOverride) return [];
  try {
    const token = tokenOverride || (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null);
    if (!token || !token.includes('.')) return [];
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = JSON.parse(atob(padded));
    const rawRoles = decoded?.roles ?? decoded?.role;
    if (!rawRoles) return [];
    if (Array.isArray(rawRoles)) {
      return rawRoles.map((r) => String(r).trim()).filter(Boolean);
    }
    if (typeof rawRoles === 'string') {
      const trimmed = rawRoles.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.map((r) => String(r).trim()).filter(Boolean);
          }
        } catch {}
      }
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
  } catch {
    // Ignore JWT decode failures
  }
  return [];
};
