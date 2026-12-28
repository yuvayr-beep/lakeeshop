import * as XLSX from 'xlsx';

export interface ReferenceClient {
  clientCode: string;
  clientName: string;
}

export interface ReferenceBusinessUnit {
  buCode: string;
  buName: string;
  clientId: string;
}

export interface ReferencePriceType {
  code: string;
  displayName: string;
}

export const TEMPLATE_COLUMNS = [
  'Client Code',
  'Business Unit Code',
  'Product SKU',
  'SKU Code',
  'Price Type',
  'Client SKU Code',
  'Min Qty',
  'Buffer Stock',
  'Lead Time Days',
  'Base Price',
  'Shipping Price',
  'Tax Price',
  'Customer Discount',
  'Selling Price',
  'Transfer Price',
  'Courier Price',
  'Lakee Price',
  'Lakee Courier Price',
  'Commission Percent',
  'Discount Percent',
  'Valid From',
  'Valid To',
  'Is Listed',
  'Is Featured',
  'Status'
] as const;

export const REFERENCE_CLIENTS: ReferenceClient[] = [
  {"clientCode":"AAM","clientName":"Anantha & Anantha Metal Stores"},
  {"clientCode":"ADC","clientName":"AdvantageClub"},
  {"clientCode":"ART","clientName":"EXFILE INFO TECH"},
  {"clientCode":"AUR","clientName":"AU Rewardz"},
  {"clientCode":"AXIS","clientName":"AXIS BANK"},
  {"clientCode":"BC","clientName":"BIG CITY"},
  {"clientCode":"BPK","clientName":"Benepik Technology Pvt. Ltd"},
  {"clientCode":"BTE","clientName":"Budgetree"},
  {"clientCode":"BZL","clientName":"BZ LOYALTY"},
  {"clientCode":"CC","clientName":"CUSTCAP SOLUTIONS PRIVATE LIMITED"},
  {"clientCode":"CG","clientName":"COLORGENICS MARKETING SERVICES PVT. LTD"},
  {"clientCode":"Den","clientName":"Denzei"},
  {"clientCode":"DP","clientName":"Dpanda"},
  {"clientCode":"EAFI","clientName":"Earnest Fintech"},
  {"clientCode":"EASY","clientName":"Easyrewardz"},
  {"clientCode":"ELV","clientName":"Elevatoz"},
  {"clientCode":"EVOBR","clientName":"EVOLVE BRANDS"},
  {"clientCode":"FBX","clientName":"FoxBox Rewards"},
  {"clientCode":"FLT","clientName":"Fleetguard Filters Private Limited"},
  {"clientCode":"GNA","clientName":"GN Alliances"},
  {"clientCode":"GPT","clientName":"Gifting Labs Pvt. Ltd"},
  {"clientCode":"GRS","clientName":"GLOBAL REWARD SOLUTIONS"},
  {"clientCode":"GYF","clientName":"GYFTR"},
  {"clientCode":"HDFC001","clientName":"Lakeeshop"},
  {"clientCode":"HUMO","clientName":"Hubble Money"},
  {"clientCode":"IGP","clientName":"JOIN COMMERCE PRIVATE LIMITED"},
  {"clientCode":"INL","clientName":"Incentix Loyalty"},
  {"clientCode":"JD","clientName":"JD COM"},
  {"clientCode":"JM","clientName":"jupiter money"},
  {"clientCode":"LOY","clientName":"LOYLOGIC"},
  {"clientCode":"LTW","clientName":"LOYLTWO3KS IT PRIVATE LIMITED"},
  {"clientCode":"LX","clientName":"LoyaltyXpert"},
  {"clientCode":"LYLT","clientName":"LOYLTY"},
  {"clientCode":"MFP","clientName":"MUFINPAY"},
  {"clientCode":"NCP","clientName":"NetCarrots.Com Pvt. Ltd"},
  {"clientCode":"NPAY","clientName":"NUPIPAY"},
  {"clientCode":"OCT","clientName":"OC TANNER"},
  {"clientCode":"P2O","clientName":"PERFUME 2 ORDER"},
  {"clientCode":"PAYTM","clientName":"PAYTM"},
  {"clientCode":"PBF","clientName":"PAY BY FLIP"},
  {"clientCode":"PPPL","clientName":"Paragon Polymer Products Private Limited"},
  {"clientCode":"RG","clientName":"REWARDGENIX PRIVATE LIMITED"},
  {"clientCode":"RP","clientName":"Reward Port"},
  {"clientCode":"RTS","clientName":"RANE"},
  {"clientCode":"TATA","clientName":"TATA"},
  {"clientCode":"TBLB","clientName":"The Brand Look Book"},
  {"clientCode":"TEST999","clientName":"BI WORLDWIDE INDIA PRIVATE LIMITED"},
  {"clientCode":"TNP","clientName":"TAG N PAY"},
  {"clientCode":"TOL","clientName":"TAJONLINE"},
  {"clientCode":"TRS","clientName":"THE REWARD STORE"},
  {"clientCode":"UDS","clientName":"UPDATER SERVICES LTD"},
  {"clientCode":"VAN","clientName":"VANANAM"},
  {"clientCode":"VC","clientName":"VANTAGE CIRCLE"},
  {"clientCode":"voucher","clientName":"Vouchagram India Private Limited"},
  {"clientCode":"XOXO","clientName":"XOXODAY"},
  {"clientCode":"ZILL","clientName":"Zillion Rewards"},
  {"clientCode":"ZRPL","clientName":"Zeitgeist Retail Pvt. Ltd"}
];

export const REFERENCE_BUSINESS_UNITS: ReferenceBusinessUnit[] = [
  {"buCode":"AAM","buName":"Anantha & Anantha Metal Stores","clientId":"69"},
  {"buCode":"ADC","buName":"AdvantageClub","clientId":"72"},
  {"buCode":"ART","buName":"EXFILE INFO TECH","clientId":"25"},
  {"buCode":"AUR","buName":"AU Rewardz","clientId":"77"},
  {"buCode":"B2B","buName":"AXIS BANK","clientId":"6"},
  {"buCode":"BC","buName":"BIG CITY","clientId":"34"},
  {"buCode":"BIW","buName":"BI WORLDWIDE INDIA PRIVATE LIMITED","clientId":"7"},
  {"buCode":"BPK","buName":"Benepik Technology Pvt. Ltd","clientId":"54"},
  {"buCode":"BTE_BU","buName":"Budgetree Default BU","clientId":"81"},
  {"buCode":"BZL","buName":"BZ LOYALTY","clientId":"61"},
  {"buCode":"CC","buName":"CUSTCAP SOLUTIONS PRIVATE LIMITED","clientId":"43"},
  {"buCode":"CG","buName":"COLORGENICS MARKETING SERVICES PVT. LTD","clientId":"59"},
  {"buCode":"Den_BU","buName":"Denzei Default BU","clientId":"83"},
  {"buCode":"DP","buName":"Dpanda","clientId":"37"},
  {"buCode":"EAFI","buName":"Earnest Fintech","clientId":"51"},
  {"buCode":"EASY","buName":"Easyrewardz","clientId":"10"},
  {"buCode":"ELV","buName":"Elevatoz","clientId":"28"},
  {"buCode":"EQUITAS","buName":"Xchange Rewards","clientId":"63"},
  {"buCode":"EVOBR","buName":"EVOLVE BRANDS","clientId":"12"},
  {"buCode":"FBX","buName":"FoxBox Rewards","clientId":"40"},
  {"buCode":"FLT","buName":"Fleetguard Filters Private Limited","clientId":"33"},
  {"buCode":"GNA","buName":"GN Alliances","clientId":"79"},
  {"buCode":"GPT","buName":"Gifting Labs Pvt. Ltd","clientId":"65"},
  {"buCode":"GRS","buName":"GLOBAL REWARD SOLUTIONS","clientId":"26"},
  {"buCode":"GYF","buName":"GYFTR","clientId":"76"},
  {"buCode":"HUMO","buName":"Hubble Money","clientId":"55"},
  {"buCode":"IGP","buName":"JOIN COMMERCE PRIVATE LIMITED","clientId":"29"},
  {"buCode":"INDUS","buName":"IndusInd Bank","clientId":"74"},
  {"buCode":"INL_BU","buName":"Incentix Loyalty Default BU","clientId":"84"},
  {"buCode":"JD","buName":"JD COM","clientId":"41"},
  {"buCode":"JM","buName":"jupiter money","clientId":"66"},
  {"buCode":"LOY","buName":"LOYLOGIC","clientId":"13"},
  {"buCode":"LS","buName":"Lakeeshop","clientId":"30"},
  {"buCode":"LTW","buName":"LOYLTWO3KS IT PRIVATE LIMITED","clientId":"31"},
  {"buCode":"LX","buName":"LoyaltyXpert","clientId":"75"},
  {"buCode":"LYLT","buName":"LOYLTY","clientId":"14"},
  {"buCode":"MFP","buName":"MUFINPAY","clientId":"52"},
  {"buCode":"NCP","buName":"NetCarrots.Com Pvt. Ltd","clientId":"45"},
  {"buCode":"NPAY","buName":"NUPIPAY","clientId":"39"},
  {"buCode":"OCT","buName":"OC TANNER","clientId":"16"},
  {"buCode":"P2O","buName":"PERFUME 2 ORDER","clientId":"17"},
  {"buCode":"PAYTM","buName":"PAYTM","clientId":"68"},
  {"buCode":"PBF_BU","buName":"PAY BY FLIP Default BU","clientId":"82"},
  {"buCode":"PPPL","buName":"Paragon Polymer Products Private Limited","clientId":"70"},
  {"buCode":"RG","buName":"REWARDGENIX PRIVATE LIMITED","clientId":"58"},
  {"buCode":"RP","buName":"Reward Port","clientId":"35"},
  {"buCode":"RTS","buName":"RANE","clientId":"27"},
  {"buCode":"SBI REWARDS","buName":"SBI REWARDS","clientId":"67"},
  {"buCode":"TATA","buName":"TATA","clientId":"22"},
  {"buCode":"TBLB","buName":"The Brand Look Book","clientId":"73"},
  {"buCode":"TNP","buName":"TAG N PAY","clientId":"80"},
  {"buCode":"TOL","buName":"TAJONLINE","clientId":"23"},
  {"buCode":"TRS","buName":"THE REWARD STORE","clientId":"62"},
  {"buCode":"UDS","buName":"UPDATER SERVICES LTD","clientId":"38"},
  {"buCode":"VAN","buName":"VANANAM","clientId":"71"},
  {"buCode":"VC","buName":"VANTAGE CIRCLE","clientId":"42"},
  {"buCode":"voucher","buName":"Vouchagram India Private Limited","clientId":"78"},
  {"buCode":"XOXO","buName":"XOXODAY","clientId":"24"},
  {"buCode":"YES","buName":"YES Rewardz","clientId":"49"},
  {"buCode":"YUV","buName":"Yuvaraj","clientId":"81"},
  {"buCode":"ZILL","buName":"Zillion Rewards","clientId":"36"},
  {"buCode":"ZRPL","buName":"Zeitgeist Retail Pvt. Ltd","clientId":"47"}
];

export const REFERENCE_PRICE_TYPES: ReferencePriceType[] = [
  {"code":"REGULAR","displayName":"Regular Price"},
  {"code":"OFFER","displayName":"Offer Price"},
  {"code":"SEASONAL","displayName":"Seasonal Price"},
  {"code":"FESTIVAL","displayName":"Festival Price"}
];

/**
 * Attempt to auto-detect client from rows (e.g. from "Client Name" column).
 */
export function detectClientFromOldErpRows(rows: any[]): { clientCode: string; clientName: string; buCode: string } | null {
  if (!rows || rows.length === 0) return null;
  const firstWithClient = rows.find(r => r['Client Name'] || r['clientName'] || r['Client'] || r['client']);
  const clientVal = (firstWithClient?.['Client Name'] || firstWithClient?.['clientName'] || firstWithClient?.['Client'] || firstWithClient?.['client'] || '').toString().trim();
  if (!clientVal) return null;

  const lower = clientVal.toLowerCase();
  const match = REFERENCE_CLIENTS.find(c => 
    c.clientName.toLowerCase() === lower || 
    c.clientCode.toLowerCase() === lower ||
    lower.includes(c.clientCode.toLowerCase()) ||
    c.clientName.toLowerCase().includes(lower)
  );

  if (match) {
    const bu = REFERENCE_BUSINESS_UNITS.find(b => 
      b.buName.toLowerCase() === match.clientName.toLowerCase() ||
      b.buCode.toLowerCase() === match.clientCode.toLowerCase()
    );
    return {
      clientCode: match.clientCode,
      clientName: match.clientName,
      buCode: bu ? bu.buCode : 'B2B'
    };
  }

  return null;
}

export interface ConvertOptions {
  clientCode: string;
  buCode: string;
  priceType?: string;
  validFromDate?: string;
}

/**
 * Converts Old ERP row array to the 25-column format required by the New ERP upload template.
 */
export function convertOldErpRows(rows: any[], options: ConvertOptions): Record<string, any>[] {
  const today = options.validFromDate || new Date().toISOString().split('T')[0];
  const priceType = options.priceType || 'REGULAR';

  return rows.map((row) => {
    const costPrice = Number(row['Cost Price'] || row['costPrice'] || row['cost_price']) || 0;
    const shippingCost = Number(row['Shipping Cost'] || row['shippingCost'] || row['shipping_cost']) || 0;

    const rawTransfer = row['Transfer Price'] ?? row['transferPrice'] ?? row['transfer_price'];
    let transferPrice = rawTransfer !== undefined && rawTransfer !== null && rawTransfer !== '' ? Number(rawTransfer) : 0;
    if (!transferPrice) {
      transferPrice = (costPrice + shippingCost) || Number(row['Client Sell Price'] || row['clientSellPrice']) || 0;
    }

    const rawSell = row['Client Sell Price'] ?? row['clientSellPrice'] ?? row['client_sell_price'];
    let clientSellPrice = rawSell !== undefined && rawSell !== null && rawSell !== '' ? Number(rawSell) : 0;
    if (!clientSellPrice) {
      clientSellPrice = transferPrice;
    }

    const sku = String(row['SKU Code'] || row['skuCode'] || row['sku'] || '').trim();
    const clientSku = String(row['Client Prod Code'] || row['clientProdCode'] || row['client_sku'] || sku).trim();

    return {
      'Client Code': options.clientCode,
      'Business Unit Code': options.buCode,
      'Product SKU': sku,
      'SKU Code': sku,
      'Price Type': priceType,
      'Client SKU Code': clientSku,
      'Min Qty': 1,
      'Buffer Stock': 0,
      'Lead Time Days': 0,
      'Base Price': costPrice,
      'Shipping Price': shippingCost,
      'Tax Price': 0,
      'Customer Discount': 0,
      'Selling Price': clientSellPrice,
      'Transfer Price': transferPrice,
      'Courier Price': shippingCost,
      'Lakee Price': costPrice,
      'Lakee Courier Price': shippingCost,
      'Commission Percent': 0,
      'Discount Percent': 0,
      'Valid From': today,
      'Valid To': '',
      'Is Listed': 'TRUE',
      'Is Featured': 'FALSE',
      'Status': 'TRUE'
    };
  });
}

/**
 * Generates an XLSX Workbook containing the Client Share Addition sheet and reference sheets.
 */
export function buildClientShareWorkbook(convertedRows: Record<string, any>[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // 1. Client Share Addition sheet
  const shareSheet = XLSX.utils.json_to_sheet(convertedRows, {
    header: [...TEMPLATE_COLUMNS]
  });
  XLSX.utils.book_append_sheet(wb, shareSheet, 'Client Share Addition');

  // 2. Clients reference sheet
  const clientsData = REFERENCE_CLIENTS.map(c => ({
    'Client Code': c.clientCode,
    'Client Name': c.clientName
  }));
  const clientsSheet = XLSX.utils.json_to_sheet(clientsData, {
    header: ['Client Code', 'Client Name']
  });
  XLSX.utils.book_append_sheet(wb, clientsSheet, 'Clients');

  // 3. Business Units reference sheet
  const buData = REFERENCE_BUSINESS_UNITS.map(b => ({
    'Business Unit Code': b.buCode,
    'Business Unit Name': b.buName,
    'Client ID': b.clientId
  }));
  const buSheet = XLSX.utils.json_to_sheet(buData, {
    header: ['Business Unit Code', 'Business Unit Name', 'Client ID']
  });
  XLSX.utils.book_append_sheet(wb, buSheet, 'Business Units');

  // 4. Price Types reference sheet
  const ptData = REFERENCE_PRICE_TYPES.map(p => ({
    'Price Type Code': p.code,
    'Display Name': p.displayName
  }));
  const ptSheet = XLSX.utils.json_to_sheet(ptData, {
    header: ['Price Type Code', 'Display Name']
  });
  XLSX.utils.book_append_sheet(wb, ptSheet, 'Price Types');

  // 5. Booleans reference sheet
  const boolSheet = XLSX.utils.aoa_to_sheet([['TRUE'], ['FALSE']]);
  XLSX.utils.book_append_sheet(wb, boolSheet, 'Booleans');

  return wb;
}
