'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  RotateCcw,
  QrCode,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  AlertOctagon,
  Loader2,
  Camera,
  Send,
  Package,
  Layers,
  ShieldCheck,
  ExternalLink,
  UploadCloud,
  X,
  Trash2,
  Video,
  Square,
  Circle,
  Download,
  Search,
  Copy,
  Check,
  Truck,
  ShieldAlert,
  FileText,
  Calendar,
  Clock,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ReturnedStockCondition,
  CourierReturnScanItem,
} from '@/types/courierReturn';
import { courierReturnService, MediaUploadResponse } from '@/services/courierReturnApi';
import {
  surplusStockService,
  SurplusProductSearchItem,
} from '@/services/surplusStock.service';
import { returnsService } from '@/services/returns.service';
import { statusCheckReportService, StatusCheckReportDetails } from '@/services/statusCheckReport.service';
import {
  playSuccessBeep,
  playErrorBeep,
  isTransitionFailedMessage,
} from '@/services/outscan.service';
import { MarkExpectedReturnModal } from '@/app/admin/orders/reship/components/MarkExpectedReturnModal';

const isDeliveredExecution = (details?: StatusCheckReportDetails | null): boolean => {
  if (!details) return false;
  const code = details.executionStatus != null ? Number(details.executionStatus) : null;
  const name = String(details.executionStatusName || details.statusName || '').toUpperCase();
  return code === 11 || (name.includes('DELIVERED') && !name.includes('REVERSE_PICKUP'));
};

const isAlreadyInwardedExecution = (details?: StatusCheckReportDetails | null): boolean => {
  if (!details) return false;
  const code = details.executionStatus != null ? Number(details.executionStatus) : null;
  const name = String(details.executionStatusName || details.statusName || '').toUpperCase();
  return (
    code === 13 ||
    code === 20 ||
    name === 'RETURNED' ||
    name === 'REVERSE_PICKUP_RECEIVED'
  );
};

const isExpectingReturnExecution = (details?: StatusCheckReportDetails | null): boolean => {
  if (!details) return false;
  const code = details.executionStatus != null ? Number(details.executionStatus) : null;
  const name = String(details.executionStatusName || details.statusName || '').toUpperCase();
  return code === 12 || name === 'EXPECTING_RETURN';
};

// Deterministic Time Formatter
const formatTime = (isoString: string): string => {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const formattedHours = (hours % 12 || 12).toString().padStart(2, '0');
  return `${formattedHours}:${minutes}:${seconds} ${ampm}`;
};

const getNowIsoDateTime = (): string => {
  return new Date().toISOString().slice(0, 19);
};

const STORAGE_KEY = 'lakee_rto_return_scan_history_v3';

export default function CourierReturnIntakeClient() {
  const [isMounted, setIsMounted] = useState<boolean>(false);

  // Form input & selection
  const [identifier, setIdentifier] = useState<string>('');
  const [returnCategory, setReturnCategory] = useState<'RTO' | 'REVERSE_PICKUP'>('RTO');
  const [stockCondition, setStockCondition] = useState<ReturnedStockCondition>('AVAILABLE');
  const [remarks, setRemarks] = useState<string>('');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState<string>('');
  const [uploadingMedia, setUploadingMedia] = useState<boolean>(false);

  // Wrong Product Sent Dropdown State (search API after 3+ chars)
  const [wrongProductQuery, setWrongProductQuery] = useState<string>('');
  const [wrongProductResults, setWrongProductResults] = useState<SurplusProductSearchItem[]>([]);
  const [loadingWrongProducts, setLoadingWrongProducts] = useState<boolean>(false);
  const [wrongProductDropdownOpen, setWrongProductDropdownOpen] = useState<boolean>(false);
  const [selectedWrongProduct, setSelectedWrongProduct] = useState<{
    id: number;
    sku: string;
    name: string;
  } | null>(null);
  const wrongProductDropdownRef = useRef<HTMLDivElement>(null);
  const [scanSubmitting, setScanSubmitting] = useState<boolean>(false);

  // Instant Order Execution Status Lookup
  const [lookingUpParcel, setLookingUpParcel] = useState<boolean>(false);
  const [parcelPreview, setParcelPreview] = useState<StatusCheckReportDetails | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [expectedReturnModalOpen, setExpectedReturnModalOpen] = useState<boolean>(false);

  // Scan history list
  const [scanHistory, setScanHistory] = useState<CourierReturnScanItem[]>([]);
  const [scanMessage, setScanMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Bulk Upload Modal State
  const [showBulkUploadModal, setShowBulkUploadModal] = useState<boolean>(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkUploading, setBulkUploading] = useState<boolean>(false);
  const [bulkBarcodeType, setBulkBarcodeType] = useState<string>('AWB');
  const [bulkStatusId, setBulkStatusId] = useState<number>(13);
  const [bulkDefaultDate, setBulkDefaultDate] = useState<string>(getNowIsoDateTime());
  const [bulkResults, setBulkResults] = useState<{
    totalCount: number;
    passCount: number;
    failCount: number;
    errors?: Array<string | Record<string, any>>;
    failures?: Array<{ identifier?: string; reason?: string; [key: string]: any }>;
  } | null>(null);

  // Proof Upload Source Mode: 'FILE' | 'WEBCAM'
  const [proofSourceMode, setProofSourceMode] = useState<'FILE' | 'WEBCAM'>('FILE');

  // Webcam Capture Modal & Stream State
  const [showWebcamModal, setShowWebcamModal] = useState<boolean>(false);
  const [isWebcamActive, setIsWebcamActive] = useState<boolean>(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);

  // Table filtering & Lightbox
  const [tableSearch, setTableSearch] = useState<string>('');
  const [tableConditionFilter, setTableConditionFilter] = useState<'ALL' | ReturnedStockCondition>('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const scanInputRef = useRef<HTMLInputElement>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // =========================================================================
  // INITIALIZATION & SHORTCUTS
  // =========================================================================
  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setScanHistory(parsed);
          }
        } catch (e) {
          console.warn('Failed to parse saved RTO scan history:', e);
        }
      }
    }
    scanInputRef.current?.focus();
  }, []);

  const saveScanHistory = (newList: CourierReturnScanItem[]) => {
    setScanHistory(newList);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newList));
    }
  };

  // Keyboard shortcut listener: Esc clears desk
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClearDesk();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // =========================================================================
  // ORDER STATUS CHECK LOOKUP (Instant Execution Details)
  // Calls POST /order/executions/status-check with [cleanId]
  // =========================================================================
  const handleLookupParcel = async (identifierToLookup?: string): Promise<StatusCheckReportDetails | null> => {
    const cleanId = (identifierToLookup || identifier).trim();
    if (!cleanId) return null;

    try {
      setLookingUpParcel(true);
      setLookupError(null);
      const details = await statusCheckReportService.getStatusCheckDetails(cleanId);

      if (details && (details.executionId || details.matchedValue || details.orderRefNo)) {
        setParcelPreview(details);

        // Auto-configure category based on status/return information if available
        if (
          details.executionStatus === 20 ||
          details.executionStatusName?.toLowerCase().includes('reverse')
        ) {
          setReturnCategory('REVERSE_PICKUP');
        } else {
          setReturnCategory('RTO');
        }

        toast.success(`Found order details for "${cleanId}" (Execution ID: #${details.executionId || 'N/A'})`);
        return details;
      } else {
        setParcelPreview(null);
        const notFoundMsg = `No order execution found for "${cleanId}". Please verify the identifier.`;
        setLookupError(notFoundMsg);
        toast.error(notFoundMsg);
        return null;
      }
    } catch (err: any) {
      console.warn('Status check lookup error:', err);
      setParcelPreview(null);
      const errMsg = err?.message || `Failed to lookup details for "${cleanId}"`;
      setLookupError(errMsg);
      toast.error(errMsg);
      return null;
    } finally {
      setLookingUpParcel(false);
    }
  };

  // Click-outside & debounced search for Wrong Product Sent dropdown
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        wrongProductDropdownRef.current &&
        !wrongProductDropdownRef.current.contains(e.target as Node)
      ) {
        setWrongProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!wrongProductDropdownOpen) return;
    const trimmed = wrongProductQuery.trim();
    if (
      selectedWrongProduct &&
      (trimmed === selectedWrongProduct.name || trimmed === selectedWrongProduct.sku)
    ) {
      return;
    }
    if (trimmed.length < 3) {
      setWrongProductResults([]);
      setLoadingWrongProducts(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingWrongProducts(true);
      try {
        const items = await surplusStockService.searchProducts(trimmed);
        if (!cancelled) {
          setWrongProductResults(items);
        }
      } catch (err) {
        console.error('Wrong product search error:', err);
        if (!cancelled) setWrongProductResults([]);
      } finally {
        if (!cancelled) setLoadingWrongProducts(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wrongProductQuery, wrongProductDropdownOpen, selectedWrongProduct]);

  const handleClearDesk = () => {
    setIdentifier('');
    setRemarks('');
    setEvidenceFileUrl('');
    setSelectedWrongProduct(null);
    setWrongProductQuery('');
    setWrongProductResults([]);
    setWrongProductDropdownOpen(false);
    setStockCondition('AVAILABLE');
    setReturnCategory('RTO');
    setParcelPreview(null);
    setLookupError(null);
    setScanMessage(null);
    scanInputRef.current?.focus();
  };

  // =========================================================================
  // WEBCAM STREAM CONTROLS
  // =========================================================================
  const startWebcam = async () => {
    setWebcamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'environment' },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsWebcamActive(true);
    } catch (err: any) {
      try {
        const videoOnlyStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = videoOnlyStream;
        if (videoRef.current) {
          videoRef.current.srcObject = videoOnlyStream;
          videoRef.current.play();
        }
        setIsWebcamActive(true);
      } catch (err2: any) {
        setWebcamError(err2.message || 'Could not access camera. Please grant camera permission.');
      }
    }
  };

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsWebcamActive(false);
    setIsRecordingVideo(false);
    setRecordingSeconds(0);
  };

  const openWebcamModal = () => {
    setShowWebcamModal(true);
    setTimeout(() => {
      startWebcam();
    }, 150);
  };

  const closeWebcamModal = () => {
    stopWebcam();
    setShowWebcamModal(false);
  };

  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, []);

  const handleTakeSnapshot = async () => {
    if (!videoRef.current || !streamRef.current) return;
    setUploadingMedia(true);
    setScanMessage(null);

    try {
      const videoEl = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth || 1280;
      canvas.height = videoEl.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      }

      canvas.toBlob(async (blob) => {
        if (!blob) {
          setScanMessage({ type: 'error', text: 'Failed to capture webcam snapshot frame.' });
          setUploadingMedia(false);
          return;
        }

        const file = new File([blob], `webcam_snapshot_${Date.now()}.png`, { type: 'image/png' });
        try {
          const res: MediaUploadResponse = await courierReturnService.uploadMediaProof(file);
          setEvidenceFileUrl(res.publicUrl || res.url || '');
          setScanMessage({ type: 'success', text: 'Webcam snapshot photo saved & uploaded successfully!' });
          closeWebcamModal();
        } catch (err: any) {
          setScanMessage({ type: 'error', text: `Failed to upload webcam photo: ${err.message || 'Upload error'}` });
        } finally {
          setUploadingMedia(false);
        }
      }, 'image/png');
    } catch (err: any) {
      setScanMessage({ type: 'error', text: `Snapshot error: ${err.message}` });
      setUploadingMedia(false);
    }
  };

  const handleStartRecording = () => {
    if (!streamRef.current) return;
    recordedChunksRef.current = [];
    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : 'video/mp4';

      const mediaRecorder = new MediaRecorder(streamRef.current, { mimeType });

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const rawMime = mediaRecorder.mimeType || 'video/mp4';
        const cleanMime = rawMime.split(';')[0].trim();
        const ext = cleanMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type: cleanMime });
        const file = new File([blob], `webcam_video_${Date.now()}.${ext}`, { type: cleanMime });

        setUploadingMedia(true);
        try {
          const res: MediaUploadResponse = await courierReturnService.uploadMediaProof(file);
          setEvidenceFileUrl(res.publicUrl || res.url || '');
          setScanMessage({ type: 'success', text: 'Webcam video recorded & uploaded successfully!' });
          closeWebcamModal();
        } catch (err: any) {
          setScanMessage({ type: 'error', text: `Failed to upload recorded video: ${err.message || 'Upload error'}` });
        } finally {
          setUploadingMedia(false);
        }
      };

      mediaRecorder.start(300);
      mediaRecorderRef.current = mediaRecorder;
      setIsRecordingVideo(true);
      setRecordingSeconds(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      alert(`Could not start video recorder: ${err.message}`);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecordingVideo(false);
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingMedia(true);
    setScanMessage(null);
    try {
      const res: MediaUploadResponse = await courierReturnService.uploadMediaProof(file);
      setEvidenceFileUrl(res.publicUrl || res.url || '');
      setScanMessage({ type: 'success', text: `Proof media uploaded successfully!` });
    } catch (err: any) {
      setScanMessage({ type: 'error', text: `Failed to upload media proof: ${err.message || 'Server error'}` });
    } finally {
      setUploadingMedia(false);
    }
  };

  // =========================================================================
  // SUBMIT INWARD SCAN
  // Always submits with type: "EXECUTION_ID" and executionId from status check
  // =========================================================================
  const handleScanSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      setScanMessage({ type: 'error', text: 'Please enter or scan an identifier (Child Order Ref, AWB, Pack Ref, Order Ref, Execution ID).' });
      return;
    }

    setScanSubmitting(true);
    setScanMessage(null);

    // Verify if we have the execution details for this identifier
    let details = parcelPreview;
    const isCurrentMatch =
      details &&
      (details.matchedValue?.toLowerCase() === cleanId.toLowerCase() ||
        String(details.executionId) === cleanId ||
        details.childOrderRefNo?.toLowerCase() === cleanId.toLowerCase() ||
        details.awbNumber?.toLowerCase() === cleanId.toLowerCase() ||
        details.packRefNo?.toLowerCase() === cleanId.toLowerCase() ||
        details.orderRefNo?.toLowerCase() === cleanId.toLowerCase());

    if (!isCurrentMatch) {
      details = await handleLookupParcel(cleanId);
    }

    if (!details || !details.executionId) {
      playErrorBeep();
      const msg = `Unable to resolve Execution ID for "${cleanId}". Please check the reference identifier.`;
      setScanMessage({ type: 'error', text: msg });
      toast.error(msg);
      setScanSubmitting(false);
      return;
    }

    if (isDeliveredExecution(details)) {
      playErrorBeep();
      const msg = `Not allowed: Order status is DELIVERED. Mark this execution as Expected Return (Status #12) before registering return inward.`;
      setScanMessage({ type: 'error', text: msg });
      toast.error(msg);
      setScanSubmitting(false);
      return;
    }

    const nowIso = new Date().toISOString();
    const targetStatusId = returnCategory === 'RTO' ? 13 : 20;
    const resolvedExecutionId = Number(details.executionId);

    const scanItem: CourierReturnScanItem = {
      identifier: String(resolvedExecutionId), // pass executionId as identifier when type is EXECUTION_ID
      executionId: resolvedExecutionId,
      statusDate: nowIso,
      stockStatus: stockCondition,
      remarks: remarks.trim() || undefined,
      evidenceFileUrl: evidenceFileUrl.trim() || undefined,
      ...(selectedWrongProduct
        ? {
            wrongProductId: selectedWrongProduct.id,
            wrongSku: selectedWrongProduct.sku,
          }
        : {}),
      productName: details.productName || details.clientProductName || undefined,
      sku: details.productCode || details.clientProductCode || undefined,
      clientName: details.clientName || undefined,
      orderRefNo: details.orderRefNo || undefined,
      statusId: targetStatusId,
      returnCategory,
      packRefNo: details.packRefNo || undefined,
      childOrderRefNo: details.childOrderRefNo || undefined,
    };

    try {
      const response = await courierReturnService.scanReturn({
        type: 'EXECUTION_ID', // By default pass "type": "EXECUTION_ID"
        statusId: targetStatusId,
        items: [scanItem],
      });

      const isFailed =
        response?.success === false || isTransitionFailedMessage(response?.message);

      if (isFailed) {
        playErrorBeep();
        const failText = response?.message || 'Transition failed: Shipment may already be in target status.';
        setScanMessage({
          type: 'error',
          text: `Inward Failed: ${failText}`,
        });
        toast.error(`Inward failed: ${failText}`);
      } else {
        playSuccessBeep();
        setScanMessage({
          type: 'success',
          text: `Successfully inwarded ${cleanId} (Execution #${resolvedExecutionId}) as ${stockCondition} (${returnCategory === 'RTO' ? 'RTO 13' : 'Reverse Pickup 20'})`,
        });
        toast.success(`Registered return for Execution #${resolvedExecutionId}`);

        // Add to session log with entered identifier for clear operator view
        const historyItem: CourierReturnScanItem = {
          ...scanItem,
          identifier: cleanId, // keep entered identifier for display in history
        };
        const updated = [historyItem, ...scanHistory];
        saveScanHistory(updated);

        // Reset inputs
        handleClearDesk();
      }
    } catch (err: any) {
      playErrorBeep();
      console.error('Scan submission error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to register return in database.';
      setScanMessage({
        type: 'error',
        text: `API Error: ${errMsg}`,
      });
      toast.error(errMsg);
    } finally {
      setScanSubmitting(false);
    }
  };

  const handleResetLog = () => {
    if (confirm('Are you sure you want to clear session scan history?')) {
      saveScanHistory([]);
      toast.success('Session scan history cleared');
    }
  };

  // =========================================================================
  // BULK UPLOAD HANDLERS
  // =========================================================================
  const resetBulkUploadForm = () => {
    setBulkFile(null);
    setBulkBarcodeType('AWB');
    setBulkStatusId(13);
    setBulkDefaultDate(getNowIsoDateTime());
    if (bulkFileInputRef.current) {
      bulkFileInputRef.current.value = '';
    }
  };

  const normalizedBulkFailures = useMemo(() => {
    if (!bulkResults) return [] as Array<{ identifier: string; reason: string }>;

    if (Array.isArray(bulkResults.failures) && bulkResults.failures.length > 0) {
      return bulkResults.failures.map((item) => ({
        identifier: String(item?.identifier || '-').trim() || '-',
        reason: String(item?.reason || item?.error || item?.message || 'Failed').trim(),
      }));
    }

    if (Array.isArray(bulkResults.errors) && bulkResults.errors.length > 0) {
      return bulkResults.errors.map((err) => {
        if (typeof err === 'string') {
          const match = err.match(/^Row\s+\d+\s*\(([^)]+)\):\s*(.*)$/i);
          if (match) {
            return { identifier: match[1].trim(), reason: match[2].trim() };
          }
          return { identifier: '-', reason: err };
        }
        return {
          identifier: String(err?.identifier || '-').trim() || '-',
          reason: String(err?.reason || err?.error || err?.message || 'Failed').trim(),
        };
      });
    }

    return [];
  }, [bulkResults]);

  const handleDownloadFailedExcel = () => {
    if (normalizedBulkFailures.length === 0) {
      toast.error('No failed records to download.');
      return;
    }

    const headers = ['SNo', 'Source', 'Reason'];
    const rows = normalizedBulkFailures.map((item, idx) => [
      idx + 1,
      item.identifier,
      item.reason,
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    worksheet['!cols'] = [{ wch: 8 }, { wch: 24 }, { wch: 65 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Failed Returns');
    XLSX.writeFile(workbook, `return_intake_failed_${Date.now()}.xlsx`);
    toast.success(`Downloaded ${normalizedBulkFailures.length} failed record(s) to Excel.`);
  };

  const handleDownloadBulkTemplate = async (format: 'xlsx' | 'csv') => {
    try {
      await returnsService.downloadTemplate(format);
      toast.success(`Template (.${format}) downloaded successfully`);
    } catch (err) {
      toast.error('Failed to download template file');
    }
  };

  const handleBulkUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkFile) return;

    setBulkUploading(true);
    setBulkResults(null);
    try {
      const res = await courierReturnService.uploadReturnSheet(
        bulkFile,
        bulkBarcodeType,
        bulkStatusId,
        bulkDefaultDate
      );

      if (res?.data) {
        setBulkResults(res.data);
        resetBulkUploadForm();
        if (res.data.failCount === 0) {
          playSuccessBeep();
          toast.success(res.message || `Bulk upload successful for all ${res.data.passCount} items!`);
        } else {
          playErrorBeep();
          toast.warning(`Processed: ${res.data.passCount} passed, ${res.data.failCount} failed.`);
        }
      } else {
        playSuccessBeep();
        toast.success('Bulk RTO return intake sheet uploaded successfully!');
        resetBulkUploadForm();
        setShowBulkUploadModal(false);
      }
    } catch (err: any) {
      playErrorBeep();
      const errMsg = err.response?.data?.message || err.message || 'Failed to process file';
      toast.error(`Bulk upload error: ${errMsg}`);
      if (err.response?.data?.data) {
        setBulkResults(err.response.data.data);
      }
    } finally {
      setBulkUploading(false);
    }
  };

  // Export session CSV
  const handleExportSessionCSV = () => {
    if (scanHistory.length === 0) {
      toast.error('No session records to export.');
      return;
    }

    const headers = [
      'Timestamp',
      'Identifier',
      'Product Name',
      'SKU',
      'Client',
      'Return Type',
      'Stock Condition',
      'Proof Media URL',
      'Remarks',
    ];

    const rows = scanHistory.map((item) => [
      `"${item.statusDate}"`,
      `"${item.identifier}"`,
      `"${(item.productName || '').replace(/"/g, '""')}"`,
      `"${item.sku || ''}"`,
      `"${(item.clientName || '').replace(/"/g, '""')}"`,
      item.returnCategory === 'REVERSE_PICKUP' ? 'Reverse Pickup (20)' : 'Courier RTO (13)',
      item.stockStatus,
      `"${item.evidenceFileUrl || ''}"`,
      `"${(item.remarks || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `returns_session_intake_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Session report exported.');
  };

  const copyToClipboard = (text: string, key: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied "${text}"`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  // Filtered session stream
  const filteredHistory = useMemo(() => {
    return scanHistory.filter((item) => {
      if (tableConditionFilter !== 'ALL' && item.stockStatus !== tableConditionFilter) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase().trim();
        const idMatch = item.identifier.toLowerCase().includes(q);
        const prodMatch = item.productName?.toLowerCase().includes(q);
        const remMatch = item.remarks?.toLowerCase().includes(q);
        return idMatch || prodMatch || remMatch;
      }
      return true;
    });
  }, [scanHistory, tableConditionFilter, tableSearch]);

  const totalScannedCount = scanHistory.length;
  const intactCount = scanHistory.filter((s) => s.stockStatus === 'AVAILABLE').length;
  const damagedCount = scanHistory.filter((s) => s.stockStatus !== 'AVAILABLE').length;

  return (
    <div className="w-full space-y-4">
      {/* SUMMARY CONTROL BAR */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-200 dark:border-slate-800">
              <Package size={16} className="text-amber-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Return Intake Overview
              </h3>
            </div>

            {/* Total Scans */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Package size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Session Scans:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {totalScannedCount} <span className="text-[11px] font-normal text-slate-400">scanned</span>
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

            {/* Intact */}
            <div className="flex items-center gap-1.5 shrink-0">
              <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Intact (Restocked):</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {intactCount} items
              </span>
            </div>

            <div className="h-3.5 w-px bg-slate-200 dark:border-slate-800 hidden sm:block shrink-0" />

            {/* Damaged / Quarantined */}
            <div className="flex items-center gap-1.5 shrink-0">
              <AlertOctagon size={14} className="text-rose-600 dark:text-rose-400" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Damaged / Quarantined:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {damagedCount} items
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBulkUploadModal(true)}
              className="h-8 px-3 flex items-center gap-1.5 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white shadow-2xs transition-all cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Bulk Manifest Upload</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* =================================================================== */}
        {/* LEFT COLUMN: INWARD RETURN FORM */}
        {/* =================================================================== */}
        <div className="lg:col-span-1 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-amber-500" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Inward Return Form
              </h2>
            </div>
            {parcelPreview && (
              <button
                type="button"
                onClick={handleClearDesk}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Clear Desk (Esc)
              </button>
            )}
          </div>

          {scanMessage && (
            <div
              className={`p-3.5 rounded-xl space-y-2.5 text-xs font-semibold ${
                scanMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {scanMessage.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span>{scanMessage.text}</span>
              </div>

              {scanMessage.type === 'error' &&
                Boolean(parcelPreview?.executionId) &&
                !isAlreadyInwardedExecution(parcelPreview) &&
                !isExpectingReturnExecution(parcelPreview) && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => setExpectedReturnModalOpen(true)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 active:scale-95 text-white inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>Mark As Expected Return</span>
                    </button>
                  </div>
                )}
            </div>
          )}

          <form onSubmit={handleScanSubmit} className="space-y-4">
            {/* Identifier Scan / Lookup Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Scan Barcode / Enter Any Reference Identifier <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    ref={scanInputRef}
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setLookupError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !parcelPreview) {
                        e.preventDefault();
                        handleLookupParcel();
                      }
                    }}
                    placeholder="Scan package barcode, enter Child Order Ref, AWB, Pack Ref, Order Ref, Execution ID..."
                    className="w-full rounded-xl border-2 border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-indigo-900 dark:bg-slate-800 dark:text-white"
                  />
                  {identifier && (
                    <button
                      type="button"
                      onClick={handleClearDesk}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleLookupParcel()}
                  disabled={!identifier.trim() || lookingUpParcel}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="Lookup order details"
                >
                  {lookingUpParcel ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                  <span>Lookup</span>
                </button>
              </div>
              {lookupError && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-500 flex items-center gap-1">
                  <AlertCircle size={12} className="shrink-0" /> <span>{lookupError}</span>
                </p>
              )}
            </div>

            {/* PARCEL DETAILS PREVIEW (When Lookup Returns) */}
            {parcelPreview && (
              <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2 text-xs animate-scaleIn">
                <div className="flex items-center justify-between border-b border-blue-200/60 dark:border-blue-900/40 pb-1.5">
                  <span className="font-bold text-blue-900 dark:text-blue-200 uppercase text-[10px] tracking-wider flex items-center gap-1">
                    <Package size={12} /> Execution #{parcelPreview.executionId || 'N/A'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
                    {parcelPreview.executionStatusName || (parcelPreview.executionStatus ? `Status ${parcelPreview.executionStatus}` : 'FOUND')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 text-[10px]">Product / SKU</span>
                    <p className="font-bold text-slate-800 dark:text-slate-200 truncate" title={parcelPreview.productName || parcelPreview.clientProductName || ''}>
                      {parcelPreview.productName || parcelPreview.clientProductName || 'Returned Item'}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 truncate">
                      {parcelPreview.productCode || parcelPreview.clientProductCode || '-'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">Client / Courier</span>
                    <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {parcelPreview.clientName || 'Client'} &bull; {parcelPreview.courierName || 'Courier'}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 truncate">
                      AWB: {parcelPreview.awbNumber || '-'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">Customer & Destination</span>
                    <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {[parcelPreview.customerFirstName, parcelPreview.customerLastName].filter(Boolean).join(' ') || 'Customer'}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {parcelPreview.city || '-'} {parcelPreview.state ? `, ${parcelPreview.state}` : ''} {parcelPreview.pincode ? `(${parcelPreview.pincode})` : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">References</span>
                    <p className="font-mono text-[10px] text-slate-800 dark:text-slate-200 truncate" title={parcelPreview.childOrderRefNo || parcelPreview.orderRefNo || ''}>
                      Order: {parcelPreview.orderRefNo || '-'}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 truncate" title={parcelPreview.packRefNo || ''}>
                      Pack: {parcelPreview.packRefNo || '-'}
                    </p>
                  </div>
                </div>

                {parcelPreview.matchedField && (
                  <div className="pt-1.5 border-t border-blue-200/40 dark:border-blue-900/30 flex items-center justify-between text-[10px] text-blue-700 dark:text-blue-300">
                    <span>Matched by: <span className="font-semibold">{parcelPreview.matchedField}</span></span>
                    <span className="font-mono">{parcelPreview.matchedValue}</span>
                  </div>
                )}

                {isDeliveredExecution(parcelPreview) && (
                  <div className="p-3 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle size={15} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-black uppercase tracking-tight">
                          Direct Return Intake Not Allowed (DELIVERED)
                        </p>
                        <p className="text-[11px] font-medium opacity-90">
                          Orders in DELIVERED status cannot be inwarded directly. Mark this execution as Expected Return (Status #12) first.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!parcelPreview.executionId}
                      onClick={() => setExpectedReturnModalOpen(true)}
                      className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 active:scale-95 text-white flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw size={13} />
                      <span>Mark As Expected Return (Status #12)</span>
                    </button>
                  </div>
                )}

                {isExpectingReturnExecution(parcelPreview) && (
                  <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-[11px] font-semibold flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Marked as EXPECTING_RETURN (#12) — ready to register return inward.</span>
                  </div>
                )}

                {isAlreadyInwardedExecution(parcelPreview) && (
                  <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-semibold flex items-center gap-2">
                    <AlertCircle size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Already in {parcelPreview.executionStatusName || 'RETURNED'} status — return intake already completed.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* 3. Return Category Toggle (RTO vs Reverse Pickup) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Return Category (Status Routing)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReturnCategory('RTO')}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                    returnCategory === 'RTO'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Truck size={13} />
                  <span>Courier RTO (13)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReturnCategory('REVERSE_PICKUP')}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                    returnCategory === 'REVERSE_PICKUP'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <RotateCcw size={13} />
                  <span>Reverse Pickup (20)</span>
                </button>
              </div>
            </div>

            {/* 4. Quality & Stock Condition */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Quality & Stock Condition <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setStockCondition('AVAILABLE')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    stockCondition === 'AVAILABLE'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  INTACT (OK)
                </button>
                <button
                  type="button"
                  onClick={() => setStockCondition('DAMAGED')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    stockCondition === 'DAMAGED'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  DAMAGED
                </button>
                <button
                  type="button"
                  onClick={() => setStockCondition('DEFECTIVE')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    stockCondition === 'DEFECTIVE'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  DEFECTIVE
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {stockCondition === 'AVAILABLE'
                  ? 'Restores to sellable stock; auto-allocates pre-orders'
                  : 'Quarantines item from sellable stock & auto-logs to damaged pool'}
              </p>
            </div>

            {/* 5. Media Proof Upload (File / Live Webcam) */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5 text-amber-500" />
                  <span>Media Proof (Photo / Video)</span>
                </label>
                {uploadingMedia ? (
                  <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1 font-semibold">
                    <Loader2 className="h-3 w-3 animate-spin" /> Uploading...
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {stockCondition === 'AVAILABLE' ? 'Optional' : 'Proof Required'}
                  </span>
                )}
              </div>

              {/* Selector Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/70 dark:bg-slate-900/70 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setProofSourceMode('FILE')}
                  className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    proofSourceMode === 'FILE'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProofSourceMode('WEBCAM')}
                  className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    proofSourceMode === 'WEBCAM'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Video className="h-3 w-3" />
                  <span>Live Webcam</span>
                </button>
              </div>

              {/* File Option */}
              {proofSourceMode === 'FILE' && (
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleMediaUpload}
                  className="block w-full text-xs text-slate-500 dark:text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-500 file:text-white hover:file:bg-amber-600 cursor-pointer"
                />
              )}

              {/* Webcam Option */}
              {proofSourceMode === 'WEBCAM' && (
                <button
                  type="button"
                  onClick={openWebcamModal}
                  className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span>Open Webcam (Photo / Video)</span>
                </button>
              )}

              {/* Preview Attached Media */}
              {evidenceFileUrl && (
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-900 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  <div className="flex items-center gap-2 truncate">
                    <img
                      src={evidenceFileUrl}
                      alt="Proof"
                      onClick={() => setLightboxImageUrl(evidenceFileUrl)}
                      className="w-8 h-8 rounded object-cover cursor-pointer border"
                    />
                    <a
                      href={evidenceFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline truncate font-mono text-[11px]"
                    >
                      {evidenceFileUrl}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEvidenceFileUrl('')}
                    className="text-slate-400 hover:text-rose-600"
                    title="Remove proof"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* 5b. Wrong Product Sent (Searchable Product Selection Dropdown) */}
            <div
              className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2 relative"
              ref={wrongProductDropdownRef}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-amber-500" />
                  <span>Wrong Product Sent</span>
                </label>
                {selectedWrongProduct ? (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                    ID: {selectedWrongProduct.id} | {selectedWrongProduct.sku}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    Optional
                  </span>
                )}
              </div>

              <div className="relative flex items-center">
                <span className="absolute left-3 text-slate-400 pointer-events-none">
                  {loadingWrongProducts ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                </span>

                <input
                  type="text"
                  value={wrongProductQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWrongProductQuery(val);
                    if (selectedWrongProduct && val !== selectedWrongProduct.name) {
                      setSelectedWrongProduct(null);
                    }
                    setWrongProductDropdownOpen(true);
                  }}
                  onFocus={() => setWrongProductDropdownOpen(true)}
                  placeholder="Type at least 3 characters (Product Name or SKU)..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />

                {wrongProductQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWrongProduct(null);
                      setWrongProductQuery('');
                      setWrongProductResults([]);
                    }}
                    className="absolute right-2.5 text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                    title="Clear wrong product selection"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {wrongProductDropdownOpen && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                  {loadingWrongProducts ? (
                    <div className="p-3.5 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                      <span>Searching products catalog...</span>
                    </div>
                  ) : wrongProductQuery.trim().length < 3 ? (
                    <div className="p-3.5 text-center text-xs text-slate-400">
                      Type at least <strong>3 characters</strong> to search products by Name or SKU...
                    </div>
                  ) : wrongProductResults.length > 0 ? (
                    wrongProductResults.map((prod) => {
                      const prodSku = prod.defaultSku || prod.sku || prod.productCode || '';
                      const prodName = prod.baseProductName || prodSku || `Product #${prod.id}`;
                      const isSel = selectedWrongProduct?.id === prod.id;
                      return (
                        <div
                          key={prod.id}
                          onClick={() => {
                            setSelectedWrongProduct({
                              id: prod.id,
                              sku: prodSku,
                              name: prodName,
                            });
                            setWrongProductQuery(prodName);
                            setWrongProductDropdownOpen(false);
                          }}
                          className={`p-2.5 hover:bg-amber-50/70 dark:hover:bg-amber-950/40 transition-colors cursor-pointer flex items-center justify-between text-xs ${
                            isSel ? 'bg-amber-50 dark:bg-amber-950/60 font-bold' : ''
                          }`}
                        >
                          <div className="space-y-0.5 max-w-[88%]">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {prodName}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                              <span>ID: {prod.id}</span>
                              <span>•</span>
                              <span>SKU: {prodSku || 'N/A'}</span>
                              {prod.brandName && (
                                <>
                                  <span>•</span>
                                  <span className="font-sans">{prod.brandName}</span>
                                </>
                              )}
                            </div>
                          </div>
                          {isSel && <Check className="h-3.5 w-3.5 text-amber-600 shrink-0" />}
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3.5 text-center text-xs text-slate-400">
                      No products found matching &ldquo;{wrongProductQuery}&rdquo;.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 6. Remarks */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Remarks / Inspection Notes
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Outer carton crushed during courier transit..."
                className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs font-medium focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {/* 7. Action Button */}
            <button
              type="submit"
              disabled={scanSubmitting || isDeliveredExecution(parcelPreview)}
              title={
                isDeliveredExecution(parcelPreview)
                  ? 'Order is DELIVERED — mark as Expected Return (Status #12) first'
                  : undefined
              }
              className={`w-full h-10 font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer text-white disabled:opacity-50 disabled:cursor-not-allowed ${
                stockCondition === 'AVAILABLE'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : stockCondition === 'DAMAGED'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {scanSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {isDeliveredExecution(parcelPreview)
                      ? 'Mark as Expected Return First'
                      : `Register Return Inward (${stockCondition})`}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* =================================================================== */}
        {/* RIGHT COLUMN: SESSION SCAN LOG TABLE */}
        {/* =================================================================== */}
        <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800 gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-500" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Today&apos;s Inward Session Stream
              </h2>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
                {scanHistory.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Disposition Filter */}
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60 text-[11px]">
                {(['ALL', 'AVAILABLE', 'DAMAGED', 'DEFECTIVE'] as const).map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setTableConditionFilter(cond)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                      tableConditionFilter === cond
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {cond === 'ALL' ? 'All' : cond}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="relative">
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search stream..."
                  className="pl-7 pr-3 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 w-32 sm:w-40"
                />
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>

              {/* Export CSV */}
              <button
                type="button"
                onClick={handleExportSessionCSV}
                disabled={scanHistory.length === 0}
                className="px-2.5 py-1 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Download size={12} />
                <span>Export CSV</span>
              </button>

              {/* Clear Log */}
              {scanHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetLog}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Clear session scan history"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="flex-1 min-h-[300px] flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 space-y-2">
              <QrCode className="h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {scanHistory.length === 0 ? 'No return packages scanned in this session yet.' : 'No items match your filter.'}
              </p>
              <p className="text-[11px] text-slate-400">
                Scan package barcode using the form on the left to start inwarding.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-300 text-[10px]">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Identifier</th>
                    <th className="p-3">Product / SKU</th>
                    <th className="p-3 text-center">Return Type</th>
                    <th className="p-3 text-center">Stock Condition</th>
                    <th className="p-3 text-center">Proof Media</th>
                    <th className="p-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {filteredHistory.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono text-[11px]">
                        {isMounted ? formatTime(item.statusDate) : '10:30:00 AM'}
                      </td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white font-mono">
                        <div className="flex items-center gap-1.5">
                          <span>{item.identifier}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.identifier, `id_${idx}`)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            {copiedKey === `id_${idx}` ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                          </button>
                        </div>
                        {item.executionId && (
                          <div className="text-[10px] font-normal text-slate-400 mt-0.5 font-sans">
                            Exec ID: #{item.executionId} {item.packRefNo ? `• ${item.packRefNo}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="p-3 max-w-xs">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate" title={item.productName || ''}>
                          {item.productName || 'Returned Item'}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {item.sku || item.orderRefNo || item.clientName || '-'}
                        </div>
                        {item.wrongSku && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-bold">
                            Wrong Sent: {item.wrongSku} (#{item.wrongProductId})
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {item.returnCategory === 'REVERSE_PICKUP' || item.statusId === 20 ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 rounded-full inline-flex items-center gap-1">
                            <RotateCcw className="h-2.5 w-2.5" /> Reverse (20)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 rounded-full inline-flex items-center gap-1">
                            <Truck className="h-2.5 w-2.5" /> RTO (13)
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {item.stockStatus === 'AVAILABLE' && (
                          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full inline-flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3" /> Intact (Restocked)
                          </span>
                        )}
                        {item.stockStatus === 'DAMAGED' && (
                          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 rounded-full inline-flex items-center gap-1">
                            <AlertOctagon className="h-3 w-3" /> Damaged
                          </span>
                        )}
                        {item.stockStatus === 'DEFECTIVE' && (
                          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded-full inline-flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> Defective
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {item.evidenceFileUrl ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <img
                              src={item.evidenceFileUrl}
                              alt="Proof"
                              onClick={() => setLightboxImageUrl(item.evidenceFileUrl!)}
                              className="w-7 h-7 rounded object-cover cursor-pointer border border-slate-200 hover:scale-105 transition-transform"
                            />
                            <a
                              href={item.evidenceFileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">None</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300 max-w-[160px] truncate" title={item.remarks || ''}>
                        {item.remarks || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* BULK UPLOAD RETURN SHEET MODAL */}
      {/* =================================================================== */}
      {showBulkUploadModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-amber-500" />
                Bulk Return Manifest Upload
              </h3>
              <button
                type="button"
                onClick={() => {
                  resetBulkUploadForm();
                  setShowBulkUploadModal(false);
                  setBulkResults(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Template Download Step */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Step 1: Download Blank Inward Manifest Template
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBulkTemplate('xlsx')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBulkTemplate('csv')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={13} />
                  <span>Download CSV (.csv)</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleBulkUploadSubmit} className="space-y-4">
              {/* Batch Configuration Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Barcode Column Type *
                  </label>
                  <select
                    value={bulkBarcodeType}
                    onChange={(e) => setBulkBarcodeType(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="AWB">AWB Number</option>
                    <option value="COURIER_AWB">Courier AWB</option>
                    <option value="PACK_REF_NO">Pack Ref No</option>
                    <option value="EXECUTION_REF_NO">Execution Ref No</option>
                    <option value="EXECUTION_ID">Execution ID</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Target Return Type *
                  </label>
                  <select
                    value={bulkStatusId}
                    onChange={(e) => setBulkStatusId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value={13}>13: Courier RTO (RETURNED)</option>
                    <option value={20}>20: Reverse Pickup Received</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Default Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={bulkDefaultDate}
                    onChange={(e) => setBulkDefaultDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* File Dropzone */}
              <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 p-6 rounded-2xl text-center space-y-2 hover:border-amber-500 transition-colors">
                <UploadCloud className="h-8 w-8 text-amber-500 mx-auto" />
                <input
                  ref={bulkFileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  required
                  onChange={(e) => setBulkFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-500 file:text-white hover:file:bg-amber-600 cursor-pointer"
                />
                {bulkFile && (
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-2">
                    Selected: {bulkFile.name} ({(bulkFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              {/* Results Breakdown */}
              {bulkResults && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <div className="flex items-center gap-3">
                      <span>Processed: {bulkResults.totalCount}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Passed: {bulkResults.passCount}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        Failed: {bulkResults.failCount}
                      </span>
                    </div>

                    {normalizedBulkFailures.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadFailedExcel}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                      >
                        <Download size={13} />
                        <span>Download Failed Excel</span>
                      </button>
                    )}
                  </div>

                  {normalizedBulkFailures.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
                        Failed Details ({normalizedBulkFailures.length})
                      </span>
                      <div className="max-h-52 overflow-y-auto rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 scrollbar-thin">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead className="sticky top-0 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 uppercase font-bold text-[10px] border-b border-rose-200 dark:border-rose-900/60">
                            <tr>
                              <th className="py-2 px-3 w-14 text-center">SNo</th>
                              <th className="py-2 px-3 w-40">Source</th>
                              <th className="py-2 px-3">Reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40">
                            {normalizedBulkFailures.map((item, idx) => (
                              <tr
                                key={`fail-${item.identifier}-${idx}`}
                                className="hover:bg-rose-50/40 dark:hover:bg-rose-950/20"
                              >
                                <td className="py-2 px-3 text-center font-mono text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-3 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                  {item.identifier}
                                </td>
                                <td className="py-2 px-3 text-rose-700 dark:text-rose-300 break-words">
                                  {item.reason}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetBulkUploadForm();
                    setShowBulkUploadModal(false);
                    setBulkResults(null);
                  }}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkUploading || !bulkFile}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {bulkUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Process Manifest Batch</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LIVE WEBCAM CAPTURE MODAL */}
      {/* =================================================================== */}
      {showWebcamModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="h-4 w-4 text-rose-600" />
                Live Webcam Proof Capture
              </h3>
              <button onClick={closeWebcamModal} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {webcamError ? (
              <div className="p-4 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl space-y-2 text-xs">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" /> Camera Access Failed
                </p>
                <p>{webcamError}</p>
                <button
                  type="button"
                  onClick={startWebcam}
                  className="px-3 py-1.5 bg-rose-600 text-white font-bold rounded-lg hover:bg-rose-700 cursor-pointer"
                >
                  Retry Camera Permission
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center min-h-[260px]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-64 object-cover"
                  />

                  {isRecordingVideo && (
                    <div className="absolute top-3 left-3 bg-rose-600/90 text-white px-3 py-1 rounded-full text-xs font-mono font-bold flex items-center gap-2 animate-pulse shadow-md">
                      <Circle className="h-2.5 w-2.5 fill-white" />
                      REC {Math.floor(recordingSeconds / 60).toString().padStart(2, '0')}:{(recordingSeconds % 60).toString().padStart(2, '0')}
                    </div>
                  )}

                  {!isWebcamActive && !webcamError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2 bg-slate-900">
                      <Loader2 className="h-6 w-6 animate-spin text-rose-500" />
                      <span className="text-xs font-semibold">Initializing camera stream...</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={!isWebcamActive || isRecordingVideo || uploadingMedia}
                    onClick={handleTakeSnapshot}
                    className="py-2.5 px-4 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer shadow-xs"
                  >
                    <Camera className="h-4 w-4 text-rose-500" />
                    <span>Take Snapshot</span>
                  </button>

                  {!isRecordingVideo ? (
                    <button
                      type="button"
                      disabled={!isWebcamActive || uploadingMedia}
                      onClick={handleStartRecording}
                      className="py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer shadow-xs"
                    >
                      <Video className="h-4 w-4" />
                      <span>Record Video</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 animate-pulse transition-all cursor-pointer shadow-xs"
                    >
                      <Square className="h-4 w-4 fill-white" />
                      <span>Stop & Upload</span>
                    </button>
                  )}
                </div>

                {uploadingMedia && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                    Uploading captured media proof to server...
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={closeWebcamModal}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LIGHTBOX MODAL */}
      {/* =================================================================== */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-slate-900 rounded-3xl p-2 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 hover:bg-black text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Enlarged proof"
              className="max-h-[80vh] w-auto object-contain rounded-2xl"
            />
          </div>
        </div>
      )}
      {/* Mark As Expected Return Modal */}
      <MarkExpectedReturnModal
        isOpen={expectedReturnModalOpen}
        onClose={() => setExpectedReturnModalOpen(false)}
        executionId={parcelPreview?.executionId ? Number(parcelPreview.executionId) : null}
        executionRefNo={parcelPreview?.executionRefNo || parcelPreview?.childOrderRefNo}
        orderRefNo={parcelPreview?.orderRefNo || identifier}
        description="Transition execution to EXPECTING_RETURN (Status #12) so return intake can proceed."
        onSuccess={async () => {
          const lookupTarget =
            identifier.trim() ||
            parcelPreview?.matchedValue ||
            parcelPreview?.executionRefNo ||
            parcelPreview?.orderRefNo ||
            (parcelPreview?.executionId ? String(parcelPreview.executionId) : '');
          if (lookupTarget) {
            await handleLookupParcel(lookupTarget);
          }
          setScanMessage({
            type: 'success',
            text: `Marked as Expected Return (Status #12). You can now register return inward for ${lookupTarget}.`,
          });
        }}
      />
    </div>
  );
}
