const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');

// Usage: node scripts/convert-client-share.js <inputFile.csv|.xlsx> [outputFile.xlsx] [clientCode] [buCode] [templateFile.xlsx]
const args = process.argv.slice(2);
const inputFile = args[0] || 'Old_erp.csv';
const outputFile = args[1] || 'AXIS_Client_Product_Share_Ready.xlsx';
const requestedClientCode = args[2] || '';
const requestedBuCode = args[3] || '';
const templateFile = args[4] || 'template.xlsx';

if (!fs.existsSync(inputFile)) {
  console.error(`Input file not found: ${inputFile}`);
  console.log('Usage: node scripts/convert-client-share.js <inputFile.csv|.xlsx> [outputFile.xlsx] [clientCode] [buCode] [templateFile.xlsx]');
  process.exit(1);
}

console.log(`Reading input file: ${inputFile}...`);
const inputWb = xlsx.readFile(inputFile);
const inputSheet = inputWb.Sheets[inputWb.SheetNames[0]];
const rows = xlsx.utils.sheet_to_json(inputSheet);

console.log(`Loaded ${rows.length} rows from ${inputFile}.`);

// Attempt to load template workbook for reference sheets
let templateWb = null;
if (fs.existsSync(templateFile)) {
  console.log(`Using reference template: ${templateFile}`);
  templateWb = xlsx.readFile(templateFile);
}

// 57 Clients & 62 BUs reference mapping
const CLIENTS_LOOKUP = {
  'AAM': 'AAM', 'ADVANTAGECLUB': 'ADC', 'EXFILE INFO TECH': 'ART', 'AU REWARDZ': 'AUR',
  'AXIS': 'AXIS', 'AXIS BANK': 'AXIS', 'BIG CITY': 'BC', 'BENEPIK': 'BPK', 'BUDGETREE': 'BTE',
  'BZ LOYALTY': 'BZL', 'CUSTCAP': 'CC', 'COLORGENICS': 'CG', 'DENZEI': 'Den', 'DPANDA': 'DP',
  'EARNEST': 'EAFI', 'EASYREWARDZ': 'EASY', 'ELEVATOZ': 'ELV', 'EVOLVE BRANDS': 'EVOBR',
  'FOXBOX': 'FBX', 'FLEETGUARD': 'FLT', 'GN ALLIANCES': 'GNA', 'GIFTING LABS': 'GPT',
  'GLOBAL REWARD': 'GRS', 'GYFTR': 'GYF', 'LAKEESHOP': 'HDFC001', 'HUBBLE': 'HUMO',
  'JOIN COMMERCE': 'IGP', 'INCENTIX': 'INL', 'JD COM': 'JD', 'JUPITER': 'JM', 'LOYLOGIC': 'LOY',
  'LOYLTWO3KS': 'LTW', 'LOYALTYXPERT': 'LX', 'LOYLTY': 'LYLT', 'MUFINPAY': 'MFP',
  'NETCARROTS': 'NCP', 'NUPIPAY': 'NPAY', 'OC TANNER': 'OCT', 'PERFUME 2 ORDER': 'P2O',
  'PAYTM': 'PAYTM', 'PAY BY FLIP': 'PBF', 'PARAGON': 'PPPL', 'REWARDGENIX': 'RG',
  'REWARD PORT': 'RP', 'RANE': 'RTS', 'TATA': 'TATA', 'THE BRAND LOOK BOOK': 'TBLB',
  'BI WORLDWIDE': 'TEST999', 'TAG N PAY': 'TNP', 'TAJONLINE': 'TOL', 'THE REWARD STORE': 'TRS',
  'UPDATER SERVICES': 'UDS', 'VANANAM': 'VAN', 'VANTAGE CIRCLE': 'VC', 'VOUCHAGRAM': 'voucher',
  'XOXODAY': 'XOXO', 'ZILLION': 'ZILL', 'ZEITGEIST': 'ZRPL'
};

const BU_LOOKUP = {
  'AXIS': 'B2B', 'GYF': 'GYF', 'TATA': 'TATA', 'XOXO': 'XOXO', 'LYLT': 'LYLT',
  'LOY': 'LOY', 'BC': 'BC', 'RP': 'RP', 'OCT': 'OCT', 'VC': 'VC', 'JD': 'JD',
  'NCP': 'NCP', 'ZRPL': 'ZRPL', 'EASY': 'EASY', 'ELV': 'ELV', 'EVOBR': 'EVOBR'
};

// Detect client from first row if not provided
let finalClientCode = requestedClientCode;
let finalBuCode = requestedBuCode;

if (!finalClientCode && rows.length > 0) {
  const firstRow = rows[0];
  const clientName = (firstRow['Client Name'] || firstRow['clientName'] || '').toUpperCase();
  for (const [key, code] of Object.entries(CLIENTS_LOOKUP)) {
    if (clientName.includes(key)) {
      finalClientCode = code;
      break;
    }
  }
}
if (!finalClientCode) finalClientCode = 'AXIS';
if (!finalBuCode) finalBuCode = BU_LOOKUP[finalClientCode] || finalClientCode;

console.log(`Applying Client Code: ${finalClientCode}, BU Code: ${finalBuCode}`);

const today = new Date().toISOString().split('T')[0];

const convertedRows = rows.map((row) => {
  const costPrice = Number(row['Cost Price'] || row['costPrice']) || 0;
  const shippingCost = Number(row['Shipping Cost'] || row['shippingCost']) || 0;

  const rawTransfer = row['Transfer Price'] ?? row['transferPrice'];
  let transferPrice = rawTransfer !== undefined && rawTransfer !== null && rawTransfer !== '' ? Number(rawTransfer) : 0;
  if (!transferPrice) {
    transferPrice = (costPrice + shippingCost) || Number(row['Client Sell Price']) || 0;
  }

  const rawSell = row['Client Sell Price'] ?? row['clientSellPrice'];
  let clientSellPrice = rawSell !== undefined && rawSell !== null && rawSell !== '' ? Number(rawSell) : 0;
  if (!clientSellPrice) {
    clientSellPrice = transferPrice;
  }

  const sku = String(row['SKU Code'] || row['skuCode'] || '').trim();
  const clientSku = String(row['Client Prod Code'] || row['clientProdCode'] || sku).trim();

  return {
    'Client Code': finalClientCode,
    'Business Unit Code': finalBuCode,
    'Product SKU': sku,
    'SKU Code': sku,
    'Price Type': 'REGULAR',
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

const TEMPLATE_HEADERS = [
  'Client Code', 'Business Unit Code', 'Product SKU', 'SKU Code',
  'Price Type', 'Client SKU Code', 'Min Qty', 'Buffer Stock',
  'Lead Time Days', 'Base Price', 'Shipping Price', 'Tax Price',
  'Customer Discount', 'Selling Price', 'Transfer Price', 'Courier Price',
  'Lakee Price', 'Lakee Courier Price', 'Commission Percent', 'Discount Percent',
  'Valid From', 'Valid To', 'Is Listed', 'Is Featured', 'Status'
];

let wbToSave;
if (templateWb) {
  wbToSave = templateWb;
  const newSheet = xlsx.utils.json_to_sheet(convertedRows, { header: TEMPLATE_HEADERS });
  wbToSave.Sheets['Client Share Addition'] = newSheet;
} else {
  wbToSave = xlsx.utils.book_new();
  const newSheet = xlsx.utils.json_to_sheet(convertedRows, { header: TEMPLATE_HEADERS });
  xlsx.utils.book_append_sheet(wbToSave, newSheet, 'Client Share Addition');
}

xlsx.writeFile(wbToSave, outputFile);
console.log(`Converted ${convertedRows.length} rows successfully!`);
console.log(`Saved output file to: ${path.resolve(outputFile)}`);
