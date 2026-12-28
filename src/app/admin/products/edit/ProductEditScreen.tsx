'use client';
import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Eye, Send, CheckCircle2, AlertCircle,
  LayoutGrid, Bold, Italic, Link, List, ListOrdered, ImageIcon, Loader2, Code, Sparkles,
} from 'lucide-react';
import ProductDataTabs, { defaultProductDataState, ProductDataState } from '../create/components/ProductDataTabs';
import { ProductImageBox, ProductGalleryBox, CategoriesBox, BrandBox, ProductTypeBox } from '../create/components/ProductSidebar';
import axiosInstance from '@/lib/axios';
import { getMediaViewUrl } from '@/services/mediaApi';
import { canAccessDescriptionFormatter } from '@/lib/descriptionFormatter';
import {
  plainTextToStructuredHtml,
  htmlToFormattedPlainText,
  formatProductDescriptionPair,
} from '@/lib/descriptionFormatter';

type Notif = { type: 'success' | 'error'; msg: string } | null;

const SECTION_NAV = [
  { id: 'identity', label: '01 — Identity', desc: 'Name & permalink' },
  { id: 'description', label: '02 — Description', desc: 'Long-form content' },
  { id: 'data', label: '03 — Product Data', desc: 'Pricing, stock…' },
  { id: 'summary', label: '04 — Summary', desc: 'Short description' },
];

const stripHtml = (html: string) => htmlToFormattedPlainText(html);

const sanitizeDescriptionValue = (value?: string | null): string => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const stripped = trimmed
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .trim()
    .toUpperCase();
  if (stripped === 'NULL' || stripped === 'UNDEFINED') return '';
  return trimmed;
};

function SectionHeader({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-center gap-3 mb-3">
      <span className="text-xs font-semibold text-[var(--primary)]">{index}</span>
      <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
      <h2 className="text-sm text-slate-500 dark:text-slate-400">{title}</h2>
    </div>
  );
}

interface ProductEditScreenProps {
  productId: string;
}

const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];
  if (typeof raw === 'object') {
    if (raw && 'success' in raw && 'data' in raw) {
      return parseNdjson(raw.data);
    }
    return Array.isArray(raw) ? raw : [raw];
  }
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      if ('success' in parsed && 'data' in parsed) {
        return parseNdjson(parsed.data);
      }
      return Array.isArray(parsed) ? parsed : [parsed];
    }
  } catch {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          const parsedLine = JSON.parse(line);
          if (parsedLine && typeof parsedLine === 'object' && 'success' in parsedLine && 'data' in parsedLine) {
            return parsedLine.data;
          }
          return parsedLine;
        } catch {
          return line;
        }
      });
  }
  return [trimmed];
};

const parseSingleProduct = (resData: any): any => {
  const parsed = parseNdjson(resData);
  return parsed.length > 0 ? parsed[0] : null;
};

// cURL Logging Helpers for /admin/products/edit
export const logProductEditApiCurl = (
  method: string,
  endpoint: string,
  body?: any,
  acceptHeader = 'application/json'
) => {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const swaggerUrl = 'https://v2.lakeetech.com' + endpoint;
  const origin = window.location.origin;
  const proxyUrl = origin + '/api/proxy' + endpoint;

  const bodyStr = body ? (typeof body === 'string' ? body : JSON.stringify(body, null, 2)) : '';

  const swaggerLines = [
    "curl -X '" + method + "' \\",
    "  '" + swaggerUrl + "' \\",
    "  -H 'accept: " + acceptHeader + "' \\",
    "  -H 'Authorization: Bearer " + token + "'" + (body ? " \\" : ""),
    ...(body ? ["  -H 'Content-Type: application/json' \\"] : []),
    ...(body ? ["  -d '" + bodyStr + "'"] : []),
  ];

  const proxyLines = [
    "curl -X '" + method + "' \\",
    "  '" + proxyUrl + "' \\",
    "  -H 'accept: " + acceptHeader + "' \\",
    "  -H 'Authorization: Bearer " + token + "'" + (body ? " \\" : ""),
    ...(body ? ["  -H 'Content-Type: application/json' \\"] : []),
    ...(body ? ["  -d '" + bodyStr + "'"] : []),
  ];

  console.group('%c🌐 [PRODUCT EDIT] cURL Request [' + method + '] ' + endpoint, 'color: #3b82f6; font-weight: bold; font-size: 12px;');
  console.log('%c📋 cURL Command (Swagger / Production):', 'color: #10b981; font-weight: bold;');
  console.log(swaggerLines.join('\n'));
  console.log('%c🔗 Local Proxy URL:', 'color: #6366f1; font-weight: bold;');
  console.log(proxyLines.join('\n'));
  if (body) {
    console.log('%c📦 Request Payload Body:', 'color: #f59e0b; font-weight: bold;', body);
  }
  console.groupEnd();
};

export const logProductEditApiResponse = (method: string, endpoint: string, status: number, data: any) => {
  if (typeof window === 'undefined') return;
  console.group('%c✅ [PRODUCT EDIT] Response [' + status + '] ' + method + ' ' + endpoint, 'color: #10b981; font-weight: bold; font-size: 12px;');
  console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', status);
  console.log('%cResponse Body / Data:', 'color: #0284c7; font-weight: bold;', data);
  console.groupEnd();
};

export const logProductEditApiError = (method: string, endpoint: string, error: any) => {
  if (typeof window === 'undefined') return;
  const status = error?.response?.status || 'ERR';
  const errData = error?.response?.data || error?.message;
  console.group('%c❌ [PRODUCT EDIT] Error [' + status + '] ' + method + ' ' + endpoint, 'color: #ef4444; font-weight: bold; font-size: 12px;');
  console.log('%cStatus Code:', 'color: #ef4444; font-weight: bold;', status);
  console.log('%cError Details:', 'color: #ef4444; font-weight: bold;', errData);
  console.groupEnd();
};

export default function ProductEditScreen({ productId }: ProductEditScreenProps) {
  const router = useRouter();
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [plainText, setPlainText] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [editorMode, setEditorMode] = useState<'visual' | 'html'>('visual');
  const [notif, setNotif] = useState<Notif>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState('identity');
  const [loading, setLoading] = useState(false);
  const [categoryId, setCategoryId] = useState('1');
  const [brandId, setBrandId] = useState('1');
  const [productTypeId, setProductTypeId] = useState('1');
  const [productData, setProductData] = useState<ProductDataState>(defaultProductDataState);
  const [originalProduct, setOriginalProduct] = useState<any>(null);
  const [mainImage, setMainImage] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [canFormatDescriptions, setCanFormatDescriptions] = useState(false);

  useEffect(() => {
    setCanFormatDescriptions(canAccessDescriptionFormatter());
  }, []);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const toSlug = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  const showNotif = (type: 'success' | 'error', msg: string) => {
    setNotif({ type, msg });
    setTimeout(() => setNotif(null), 3200);
  };

  const scrollTo = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveSection(id);
  };

  const wordCount = plainText.trim().split(/\s+/).filter(Boolean).length;

  useEffect(() => {
    if (editorMode === 'visual' && editorRef.current) {
      if (editorRef.current.innerHTML !== description) {
        editorRef.current.innerHTML = description;
      }
    }
  }, [editorMode, description, loadingProduct]);

  const handleVisualInput = (e: React.FormEvent<HTMLDivElement>) => {
    const html = e.currentTarget.innerHTML;
    setDescription(html);
    setPlainText(htmlToFormattedPlainText(html));
  };

  const executeCommand = (command: string, value: string = '') => {
    if (editorMode !== 'visual') return;
    document.execCommand(command, false, value);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setDescription(html);
      setPlainText(htmlToFormattedPlainText(html));
    }
  };

  const handleAutoFormatDescription = () => {
    const source =
      editorMode === 'visual'
        ? editorRef.current?.innerHTML || description || plainText
        : description || plainText;
    if (!source || !source.trim()) {
      showNotif('error', 'Enter a product description first before formatting.');
      return;
    }
    const formattedHtml = plainTextToStructuredHtml(source);
    const formattedPlain = htmlToFormattedPlainText(formattedHtml);
    setDescription(formattedHtml);
    setPlainText(formattedPlain);
    if (editorRef.current) {
      editorRef.current.innerHTML = formattedHtml;
    }
    showNotif('success', 'Converted description to structured HTML and formatted plain text!');
  };

  useEffect(() => {
    if (!productId) return;
    const fetchProduct = async () => {
      setLoadingProduct(true);
      try {
        const response = await axiosInstance.get(`/prod/products/${productId}`);
        const data = parseSingleProduct(response.data);
        if (!data) throw new Error('Product details empty or malformed');
        setOriginalProduct(data);
        
        setTitle(data.baseProductName || '');
        const sanitizedHtml = sanitizeDescriptionValue(data.longDescriptionHtml);
        const sanitizedPlain = sanitizeDescriptionValue(data.longDescription);
        const htmlVal = sanitizedHtml || sanitizedPlain;
        setDescription(htmlVal);
        setPlainText(sanitizedPlain || sanitizeDescriptionValue(stripHtml(htmlVal)));
        setShortDesc(sanitizeDescriptionValue(data.shortDescription));
        setCategoryId(String(data.categoryId || '1'));
        setBrandId(String(data.brandId || '1'));
        setProductTypeId(String(data.productTypeId || '1'));
        
        if (data.images && data.images.length > 0) {
          const sorted = [...data.images].sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));
          const primaryUrl = getMediaViewUrl(sorted[0]);
          setMainImage(primaryUrl || null);
          const galleryUrls = sorted.slice(1).map((img: any) => getMediaViewUrl(img)).filter(Boolean);
          setGalleryImages(galleryUrls);
        } else {
          setMainImage(null);
          setGalleryImages([]);
        }

        // Fetch component product names if it is a combo
        let comboProductsList: any[] = [];
        if (data.comboItems && data.comboItems.length > 0) {
          comboProductsList = await Promise.all(
            data.comboItems.map(async (item: any) => {
              try {
                const compRes = await axiosInstance.get(`/prod/products/${item.componentProductId}`);
                const parsedComp = parseSingleProduct(compRes.data);
                return {
                  componentProductId: item.componentProductId,
                  quantity: item.quantity,
                  name: (parsedComp && parsedComp.baseProductName) || `Product #${item.componentProductId}`
                };
              } catch (err) {
                console.error(`Failed to fetch component product ${item.componentProductId}:`, err);
                return {
                  componentProductId: item.componentProductId,
                  quantity: item.quantity,
                  name: `Product #${item.componentProductId}`
                };
              }
            })
          );
        }

        setProductData({
          mrp: String(data.mrp || ''),
          costPrice: String(data.costPrice || ''),
          defaultCourierPrice: data.defaultCourierPrice !== null && data.defaultCourierPrice !== undefined ? String(data.defaultCourierPrice) : '',
          saleSchedule: false,
          saleFrom: '',
          saleTo: '',
          modelName: data.modelName || '',
          modelNumber: data.modelNumber || '',
          selectedHsn: String(data.hsnId || '1'),
          eanCode: data.eanCode || '',
          countryOfOrigin: data.countryOfOrigin || '',
          sku: data.defaultSku || '',
          manageStock: false,
          stockQty: '',
          allowBackorders: 'no',
          lowStockThreshold: '',
          stockStatus: 'instock',
          soldIndividually: false,
          weight: String(data.weight || ''),
          length: String(data.length || ''),
          width: String(data.width || ''),
          height: String(data.height || ''),
          shippingClass: '',
          preferredShipmentMode: data.preferredShipmentMode || 'DP',
          upsells: '',
          crossSells: '',
          variant: data.variant || '',
          size: data.size || '',
          capacity: data.capacity || '',
          packQuantity: String(data.packQuantity || '1'),
          gender: data.gender || '',
          materialCode: data.materialCode || '',
          colorCode: data.colorCode || '',
          patternFinishCode: data.patternFinishCode || '',
          editionCode: data.editionCode || '',
          selectedWarranty: data.warrantyCode || 'WAR1',
          selectedHandling: data.handlingCode || 'HHH',
          isSplit: data.isSplit || false,
          splitQuantity: String(data.splitQuantity || ''),
          surfaceQuantity: String(data.surfaceQuantity || '1'),
          comboProducts: comboProductsList,
          productType: data.isCombo ? 'grouped' : 'simple',
          externalProduct: data.isExternal || false,
        });
      } catch (err) {
        console.error('Error fetching product:', err);
        showNotif('error', 'Failed to load product details.');
      } finally {
        setLoadingProduct(false);
      }
    };
    fetchProduct();
  }, [productId]);

  const handleSave = async () => {
    if (!title.trim()) {
      showNotif('error', 'Product name is required.');
      return;
    }
    setLoading(true);
    let payload: any = null;
    try {
      const imagesPayload = [];
      if (mainImage) {
        imagesPayload.push({
          alt: 'Front view',
          url: mainImage,
          priority: 1,
        });
      }
      galleryImages.forEach((url, i) => {
        imagesPayload.push({
          alt: `Gallery view ${i + 1}`,
          url,
          priority: i + 2,
        });
      });

      const parseNullableNumber = (val: any): number | null => {
        if (val === null || val === undefined) return null;
        if (typeof val === 'string' && val.trim() === '') return null;
        const num = Number(val);
        if (isNaN(num) || num === 0) return null;
        return num;
      };

      const parseNullableString = (val: any): string | null => {
        if (val === null || val === undefined) return null;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (trimmed === '' || trimmed === '0') return null;
          return trimmed;
        }
        return null;
      };

      const lengthVal = parseNullableNumber(productData.length);
      const widthVal = parseNullableNumber(productData.width);
      const heightVal = parseNullableNumber(productData.height);
      const weightVal = parseNullableNumber(productData.weight);
      const genderVal = parseNullableString(productData.gender);

      const dimensionsPayload = (lengthVal !== null || widthVal !== null || heightVal !== null || weightVal !== null)
        ? {
            length: lengthVal,
            width: widthVal,
            height: heightVal,
            weight: weightVal,
          }
        : null;

      const formattedDesc = formatProductDescriptionPair(
        sanitizeDescriptionValue(plainText),
        sanitizeDescriptionValue(description)
      );

      payload = {
        baseProductName: title.trim(),
        defaultSku: productData.sku?.trim() || '',
        eanCode: productData.eanCode?.trim() || null,
        categoryId: Number(categoryId),
        brandId: Number(brandId),
        productTypeId: Number(productTypeId),
        modelName: productData.modelName?.trim() || '',
        modelNumber: productData.modelNumber?.trim() || null,
        variant: productData.variant?.trim() || null,
        size: productData.size?.trim() || null,
        capacity: productData.capacity?.trim() || null,
        packQuantity: productData.packQuantity ? Number(productData.packQuantity) : 1,
        colorCode: productData.colorCode?.trim() || null,
        materialCode: productData.materialCode?.trim() || null,
        gender: genderVal,
        patternFinishCode: productData.patternFinishCode?.trim() || null,
        editionCode: productData.editionCode?.trim() || null,
        warrantyCode: productData.selectedWarranty?.trim() || null,
        mrp: productData.mrp ? Number(productData.mrp) : 0,
        hsnId: Number(productData.selectedHsn) || null,
        costPrice: productData.costPrice ? Number(productData.costPrice) : 0,
        defaultCourierPrice: productData.defaultCourierPrice ? Number(productData.defaultCourierPrice) : null,
        isCombo: productData.productType === 'grouped',
        shortDescription: sanitizeDescriptionValue(shortDesc) || null,
        longDescription: formattedDesc.longDescription || null,
        longDescriptionHtml: formattedDesc.longDescriptionHtml || null,
        images: imagesPayload.length > 0 ? imagesPayload : null,
        dimensions: dimensionsPayload,
        length: lengthVal,
        width: widthVal,
        height: heightVal,
        weight: weightVal,
        preferredShipmentMode: productData.preferredShipmentMode?.trim() || 'DP',
        handlingCode: productData.selectedHandling?.trim() || null,
        isSplit: Boolean(productData.isSplit),
        splitQuantity: productData.splitQuantity ? Number(productData.splitQuantity) : null,
        surfaceQuantity: productData.surfaceQuantity ? Number(productData.surfaceQuantity) : null,
        isExternal: Boolean(productData.externalProduct),
        countryOfOrigin: productData.countryOfOrigin?.trim() || null,
        comboItems: productData.productType === 'grouped' && productData.comboProducts.length > 0 ? productData.comboProducts.map((c) => ({
          componentProductId: c.componentProductId,
          quantity: c.quantity,
        })) : null,
      };

      await axiosInstance.put(`/prod/products/${productId}`, payload);
      showNotif('success', 'Product updated successfully!');
      setTimeout(() => router.push('/admin/products/list'), 1500);
    } catch (err: any) {
      console.error('API Error details:', err);
      console.log('Request Payload:', payload);
      if (err.response) {
        console.log('Response Status:', err.response.status);
        console.log('Response Data:', err.response.data);
      }
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Failed to update product. Please try again.';
      showNotif('error', errMsg);
    } finally {
      setLoading(false);
    }
  };

  if (loadingProduct) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3">
        <Loader2 size={32} className="animate-spin text-[var(--primary)]" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading product details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-50 border-b border-slate-200 dark:border-slate-700/60 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="w-full px-6 h-14 flex items-center gap-4">
          <button
            type="button"
            onClick={() => router.push('/admin/products/list')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <LayoutGrid size={14} />
            <span>Products</span>
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <span className="text-slate-800 dark:text-white font-medium truncate max-w-[200px]">{productData.sku || 'Product Details'}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {notif && (
              <div className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border transition-all ${
                notif.type === 'success' ?'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40' :'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800/40'
              }`}>
                {notif.type === 'success' ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                {notif.msg}
              </div>
            )}
            <a
              href={`/admin/products/view?sku=${productData.sku}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Eye size={14} /> Preview
            </a>
            <button type="button" onClick={() => router.push('/admin/products/list')} className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg active:scale-95 transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {loading ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 w-full px-6 py-8">
        <div className="flex gap-6">
          {/* Left section nav */}
          <aside className="w-52 flex-shrink-0 hidden xl:block">
            <div className="sticky top-[88px] space-y-1">
              <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3 px-3">Sections</p>
              {SECTION_NAV.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollTo(s.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all ${
                    activeSection === s.id
                      ? 'bg-[var(--primary-light-bg)] text-[var(--primary)]' :'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <div className="text-sm font-medium">{s.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{s.desc}</div>
                </button>
              ))}
            </div>
          </aside>

          {/* Main content */}
          <main className="flex-1 min-w-0 space-y-6">
            {/* Section 1: Identity */}
            <section ref={(el) => { sectionRefs.current['identity'] = el; }} className="scroll-mt-20">
              <SectionHeader index="01" title="Identity" />
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl p-6 space-y-5">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Product Name</label>
                    <span className="text-red-500 text-xs">*</span>
                  </div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter a clear, descriptive product name…"
                    className="w-full bg-transparent border-none outline-none text-2xl text-slate-800 dark:text-white placeholder:text-slate-300 dark:placeholder:text-slate-600 font-medium caret-[var(--primary)]"
                  />
                  <div className="h-px bg-gradient-to-r from-[var(--primary)]/60 via-[var(--primary)]/20 to-transparent mt-2" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2 block">Permalink</label>
                  <div className="flex items-center gap-0 rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-hidden bg-slate-50 dark:bg-slate-800/50">
                    <span className="px-3 py-2.5 text-sm text-slate-500 border-r border-slate-200 dark:border-slate-700/60 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">
                      yourstore.com/product/
                    </span>
                    <span className="flex-1 px-3 py-2.5 text-sm text-[var(--primary)] font-mono truncate">
                      {toSlug(title) || 'product-slug'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Description */}
            <section ref={(el) => { sectionRefs.current['description'] = el; }} className="scroll-mt-20">
              <SectionHeader index="02" title="Long Description" />
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700/60 flex items-center gap-1 flex-wrap">
                  <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700/60 mr-2 bg-slate-100 dark:bg-slate-800 p-0.5">
                    <button
                      type="button"
                      onClick={() => setEditorMode('visual')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        editorMode === 'visual'
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      Visual
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('html')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                        editorMode === 'html'
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      <Code size={12} />
                      HTML
                    </button>
                  </div>
                  {[
                    { icon: <Bold size={13} />, title: 'Bold', action: () => executeCommand('bold') },
                    { icon: <Italic size={13} />, title: 'Italic', action: () => executeCommand('italic') },
                    { icon: <Link size={13} />, title: 'Link', action: () => {
                      const url = prompt('Enter link URL:');
                      if (url) executeCommand('createLink', url);
                    }},
                    { icon: <List size={13} />, title: 'Unordered list', action: () => executeCommand('insertUnorderedList') },
                    { icon: <ListOrdered size={13} />, title: 'Ordered list', action: () => executeCommand('insertOrderedList') },
                    { icon: <ImageIcon size={13} />, title: 'Image', action: () => {
                      const url = prompt('Enter image URL:');
                      if (url) executeCommand('insertImage', url);
                    }},
                  ].map(({ icon, title: t, action }) => (
                    <button
                      key={t}
                      type="button"
                      title={t}
                      onClick={action}
                      disabled={editorMode !== 'visual'}
                      className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors ${
                        editorMode === 'visual'
                          ? 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300'
                          : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                  <div className="ml-auto flex items-center gap-2">
                    {canFormatDescriptions && (
                    <button
                      type="button"
                      onClick={handleAutoFormatDescription}
                      title="Convert plain text or unformatted bullets into structured HTML & formatted plain text"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 transition-colors cursor-pointer"
                    >
                      <Sparkles size={12} />
                      <span>Format Description</span>
                    </button>
                    )}
                    <span className="text-xs text-slate-400 font-mono">{wordCount} words</span>
                  </div>
                </div>
                {editorMode === 'visual' ? (
                  <div
                    ref={editorRef}
                    contentEditable
                    onInput={handleVisualInput}
                    data-placeholder="Write a detailed product description in visual mode…"
                    className="w-full min-h-[250px] p-5 focus:outline-none text-sm text-slate-700 dark:text-slate-300 leading-relaxed overflow-y-auto bg-white dark:bg-slate-900 border-none prose dark:prose-invert max-w-none focus:ring-0"
                    style={{ outline: 'none' }}
                  />
                ) : (
                  <textarea
                    value={description}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDescription(val);
                      setPlainText(stripHtml(val));
                    }}
                    placeholder="Write HTML markup directly in this editor…"
                    rows={10}
                    className="w-full p-5 bg-transparent focus:outline-none text-sm text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-600 resize-none leading-relaxed font-mono"
                  />
                )}
              </div>
            </section>

            {/* Section 3: Product Data */}
            <section ref={(el) => { sectionRefs.current['data'] = el; }} className="scroll-mt-20">
              <SectionHeader index="03" title="Product Data" />
              <ProductDataTabs data={productData} onChange={setProductData} hideLinkedProducts={true} productId={productId} />
            </section>

            {/* Section 4: Short Description */}
            <section ref={(el) => { sectionRefs.current['summary'] = el; }} className="scroll-mt-20">
              <SectionHeader index="04" title="Short Description" />
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    A brief summary shown in product listings and search results. Keep it under 160 characters for best SEO.
                  </p>
                </div>
                <div className="relative">
                  <textarea
                    value={shortDesc}
                    onChange={(e) => setShortDesc(e.target.value.slice(0, 320))}
                    placeholder="A punchy one-liner that sells the product at a glance…"
                    rows={4}
                    className="w-full p-5 bg-transparent focus:outline-none text-sm text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-600 resize-none leading-relaxed"
                  />
                  <span className={`absolute bottom-3 right-4 text-xs font-mono transition-colors ${
                    shortDesc.length > 260 ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'
                  }`}>
                    {shortDesc.length}/320
                  </span>
                </div>
              </div>
            </section>
          </main>

          {/* Right sidebar */}
          <aside className="w-72 flex-shrink-0 space-y-4">
            <div className="sticky top-[88px] space-y-4">
              <CategoriesBox categoryId={categoryId} onCategoryChange={setCategoryId} />
              <ProductImageBox image={mainImage} onChange={setMainImage} />
              <ProductGalleryBox images={galleryImages} onChange={setGalleryImages} />
              <ProductTypeBox productTypeId={productTypeId} onProductTypeChange={setProductTypeId} />
              <BrandBox brandId={brandId} onBrandChange={setBrandId} />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
