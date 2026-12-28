'use client';

import React from 'react';
import {
  Package,
  User,
  FileText,
  CheckCircle2,
  Clock,
  Truck,
  AlertCircle,
  Calendar,
  ShieldCheck,
  Activity,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  statusCheckReportService,
  StatusCheckReportDetails,
  OrderTimelineItem,
  formatInvoicePrice,
  getAddressLines,
} from '@/services/statusCheckReport.service';
import ProductThumbnailPreview from '@/app/admin/components/ProductThumbnailPreview';

export const fetchFullStatusCheckDetails = async (
  query: string
): Promise<StatusCheckReportDetails | null> => {
  const data = await statusCheckReportService.getStatusCheckDetails(query);
  if (!data) return null;

  const cId =
    data.childOrderId ||
    data.child_order_id ||
    (data.childOrderRefNo?.includes('-') ? data.childOrderRefNo.split('-')[1] : null);
  const execId = data.executionId ?? null;

  const [childTimeline, , , enrichedData] = await Promise.all([
    cId
      ? statusCheckReportService.getChildTimeline(cId).catch((tErr) => {
          console.error('Failed to load child timeline:', tErr);
          return [];
        })
      : Promise.resolve([]),
    statusCheckReportService.getExecutionStatusMap().catch(() => ({})),
    statusCheckReportService.getUserNameMap().catch(() => ({})),
    statusCheckReportService.enrichStatusCheckItem(data).catch((eErr) => {
      console.warn('Failed to enrich parent order/client details:', eErr);
      return data;
    }),
  ]);

  let resolvedTimeline = childTimeline;
  if ((!resolvedTimeline || resolvedTimeline.length === 0) && execId) {
    resolvedTimeline = await statusCheckReportService.getExecutionTimeline(execId).catch(() => []);
  }

  if (resolvedTimeline && resolvedTimeline.length > 0) {
    enrichedData.timeline = resolvedTimeline;
  }

  return enrichedData;
};

export const formatStatusCheckDate = (dateStr?: string | null) => {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    });
  } catch {
    return dateStr;
  }
};

export const formatStatusCheckDateOnly = (dateStr?: string | null) => {
  if (!dateStr) return 'N/A';
  const trimmed = String(dateStr).trim();
  if (!trimmed) return 'N/A';
  const [datePart] = trimmed.split(/[T ]/);
  const segments = datePart?.split('-');
  if (segments?.length === 3) {
    const [yyyy, mm, dd] = segments.map(Number);
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    if (yyyy && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${dd} ${months[mm - 1]} ${yyyy}`;
    }
  }
  try {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-IN', {
        dateStyle: 'medium',
      });
    }
  } catch {
    // Fallback to raw string
  }
  return trimmed;
};

export const parseCourierLogString = (remarksStr?: string | null) => {
  if (!remarksStr) return null;
  if (!remarksStr.startsWith('{') && !remarksStr.includes('selectedService')) return null;

  try {
    const statusMatch = remarksStr.match(/status=([^,\}]+)/);
    const pincodeMatch = remarksStr.match(/pincode=([^,\}]+)/);
    const shipModeMatch = remarksStr.match(/shipMode=([^,\}]+)/);
    const weightMatch = remarksStr.match(/chargeableWeightKg=([^,\}]+)/);
    const totalQtyMatch = remarksStr.match(/totalQuantity=([^,\}]+)/);
    const serviceIdMatch = remarksStr.match(/serviceId=([^,\}]+)/);
    const serviceCodeMatch = remarksStr.match(/serviceCode=([^,\}]+)/);
    const serviceNameMatch = remarksStr.match(/serviceName=([^,\}]+)/);
    const todayCountMatch = remarksStr.match(/todayAssignedCount=([^,\}]+)/);
    const maxCountMatch = remarksStr.match(/maxAssignPerDay=([^,\}]+)/);

    return {
      status: statusMatch ? statusMatch[1].trim() : 'N/A',
      pincode: pincodeMatch ? pincodeMatch[1].trim() : 'N/A',
      shipMode: shipModeMatch ? shipModeMatch[1].trim() : 'N/A',
      weight: weightMatch ? `${weightMatch[1].trim()} kg` : 'N/A',
      totalQuantity: totalQtyMatch ? totalQtyMatch[1].trim() : 'N/A',
      serviceId: serviceIdMatch ? serviceIdMatch[1].trim() : 'N/A',
      serviceCode: serviceCodeMatch ? serviceCodeMatch[1].trim() : 'N/A',
      serviceName: serviceNameMatch ? serviceNameMatch[1].trim() : 'N/A',
      todayAssignedCount: todayCountMatch ? todayCountMatch[1].trim() : 'N/A',
      maxAssignPerDay: maxCountMatch ? maxCountMatch[1].trim() : 'N/A',
      raw: remarksStr,
    };
  } catch {
    return { raw: remarksStr } as any;
  }
};

export const renderStatusCheckBadge = (
  statusNum?: number | null,
  statusName?: string | null,
  isHold?: boolean | null,
  compact: boolean = false
) => {
  const pillSizeClass = compact
    ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border shadow-2xs'
    : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border shadow-2xs';
  const iconSize = compact ? 11 : 13;

  if (isHold) {
    return (
      <span
        className={`${pillSizeClass} bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-800`}
      >
        <AlertCircle size={iconSize} className="text-amber-600 dark:text-amber-400" />
        <span>HOLD</span>
      </span>
    );
  }

  const rawNum = statusNum !== undefined && statusNum !== null ? Number(statusNum) : null;
  let s = (statusName || '').trim().toUpperCase();

  if (!s && rawNum !== null) {
    switch (rawNum) {
      case 1:
        s = 'RECEIVED';
        break;
      case 2:
        s = 'ACCEPTED';
        break;
      case 3:
        s = 'STOCK_ASSIGNED';
        break;
      case 4:
        s = 'COURIER_ASSIGNED';
        break;
      case 5:
        s = 'AWB_ASSIGNED';
        break;
      case 6:
        s = 'INVOICE_PRINTED';
        break;
      case 7:
        s = 'OUTSCAN_DONE';
        break;
      case 8:
        s = 'PICKUP_CONFIRMED';
        break;
      case 9:
        s = 'IN_TRANSIT';
        break;
      case 10:
        s = 'OUT_FOR_DELIVERY';
        break;
      case 11:
        s = 'DELIVERED';
        break;
      case 12:
        s = 'EXPECTING_RETURN';
        break;
      case 13:
        s = 'RETURNED';
        break;
      case 14:
        s = 'LOST';
        break;
      case 15:
        s = 'CANCELLED';
        break;
      case 16:
        s = 'REVERSE_PICKUP_CREATED';
        break;
      case 17:
        s = 'REVERSE_PICKUP_PICKED';
        break;
      case 18:
        s = 'REVERSE_PICKUP_IN_TRANSIT';
        break;
      case 19:
        s = 'REVERSE_PICKUP_DELIVERED';
        break;
      case 20:
        s = 'REVERSE_PICKUP_RECEIVED';
        break;
      case 21:
        s = 'REVERSE_PICKUP_FAILED';
        break;
      default:
        s = `STATUS_${rawNum}`;
    }
  }

  if (!s && rawNum === null) {
    return (
      <span
        className={`rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-extrabold border border-slate-300 dark:border-slate-700 ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
        }`}
      >
        N/A
      </span>
    );
  }

  if (
    rawNum === 15 ||
    rawNum === 14 ||
    rawNum === 21 ||
    s.includes('CANCEL') ||
    s.includes('FAILED') ||
    s.includes('LOST')
  ) {
    return (
      <span
        className={`${pillSizeClass} bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-800`}
      >
        <AlertCircle size={iconSize} className="text-rose-600 dark:text-rose-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (
    rawNum === 12 ||
    rawNum === 13 ||
    (rawNum !== null && rawNum >= 16 && rawNum <= 20) ||
    s.includes('REVERSE_PICKUP') ||
    s.includes('RETURN') ||
    s.includes('RTO')
  ) {
    return (
      <span
        className={`${pillSizeClass} bg-orange-100 text-orange-800 dark:bg-orange-950/80 dark:text-orange-300 border-orange-300 dark:border-orange-800`}
      >
        <RotateCcw size={iconSize} className="text-orange-600 dark:text-orange-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (rawNum === 11 || s.includes('DELIVERED')) {
    return (
      <span
        className={`${pillSizeClass} bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800`}
      >
        <CheckCircle2 size={iconSize} className="text-emerald-600 dark:text-emerald-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (rawNum === 5 || s.includes('AWB')) {
    return (
      <span
        className={`${pillSizeClass} bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800`}
      >
        <Truck size={iconSize} className="text-indigo-600 dark:text-indigo-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (rawNum === 7 || s.includes('OUTSCAN')) {
    return (
      <span
        className={`${pillSizeClass} bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800`}
      >
        <Truck size={iconSize} className="text-cyan-600 dark:text-cyan-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (rawNum === 4 || s.includes('COURIER')) {
    return (
      <span
        className={`${pillSizeClass} bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300 dark:border-purple-800`}
      >
        <Truck size={iconSize} className="text-purple-600 dark:text-purple-400" />
        <span>{s}</span>
      </span>
    );
  }

  if (rawNum === 3 || s.includes('STOCK')) {
    return (
      <span
        className={`${pillSizeClass} bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-800`}
      >
        <Package size={iconSize} className="text-amber-600 dark:text-amber-400" />
        <span>{s}</span>
      </span>
    );
  }

  return (
    <span
      className={`${pillSizeClass} bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-300 dark:border-blue-800`}
    >
      <Activity size={iconSize} className="text-blue-600 dark:text-blue-400" />
      <span>{s}</span>
    </span>
  );
};

export const getExecutionTypeBadgeClass = (executionType?: number | null): string => {
  if (executionType === 3) {
    return 'bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-800';
  }
  if (executionType === 2) {
    return 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-800';
  }
  return 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800';
};

export const getExecutionTypeLabel = (executionType?: number | string | null): string | null => {
  if (executionType === undefined || executionType === null || executionType === '') return null;
  const num = Number(executionType);
  switch (num) {
    case 1:
      return 'PRIMARY';
    case 2:
      return 'RESHIP';
    case 3:
      return 'REVERSE_PICKUP';
    default:
      return !Number.isNaN(num) ? `TYPE_${num}` : String(executionType).trim().toUpperCase();
  }
};

export const getLatestTimelineEvent = (
  timeline?: OrderTimelineItem[] | null
): OrderTimelineItem | null => {
  if (!timeline || timeline.length === 0) return null;
  let latestIdx = 0;
  let latestTime = -Infinity;
  let latestId = -Infinity;

  timeline.forEach((ev, idx) => {
    const rawDate = ev.actionTime || ev.createdAt || ev.updatedAt;
    const parsedTime = rawDate ? new Date(rawDate).getTime() : NaN;
    const timeVal = Number.isFinite(parsedTime) ? parsedTime : -Infinity;
    const idVal = Number(ev.id);
    const safeId = Number.isFinite(idVal) ? idVal : -Infinity;

    if (
      timeVal > latestTime ||
      (timeVal === latestTime && (safeId > latestId || (safeId === latestId && idx >= latestIdx)))
    ) {
      latestTime = timeVal;
      latestId = safeId;
      latestIdx = idx;
    }
  });

  return timeline[latestIdx] || timeline[timeline.length - 1] || null;
};

export const getLatestTimelineStatusDisplay = (
  details: StatusCheckReportDetails,
  executionStatusMap: Record<number, string>
) => {
  const latestEvent = getLatestTimelineEvent(details.timeline);
  const rawStatusCode =
    latestEvent?.executionStatus ??
    (typeof latestEvent?.status === 'number' ? latestEvent.status : null) ??
    details.executionStatus ??
    details.orderLineStatus ??
    details.status ??
    null;

  const executionStatus =
    rawStatusCode !== null && rawStatusCode !== undefined && !Number.isNaN(Number(rawStatusCode))
      ? Number(rawStatusCode)
      : null;

  const mappedStatusName =
    executionStatus !== null ? executionStatusMap[executionStatus] || null : null;

  const statusName = details.isHold
    ? 'HOLD'
    : mappedStatusName ||
      latestEvent?.statusName ||
      latestEvent?.actionName ||
      details.executionStatusName ||
      details.statusName ||
      null;

  const rawExecutionType = latestEvent?.executionType ?? details.executionType ?? null;
  const executionType =
    rawExecutionType !== null &&
    rawExecutionType !== undefined &&
    !Number.isNaN(Number(rawExecutionType))
      ? Number(rawExecutionType)
      : null;

  return {
    executionStatus,
    statusName,
    executionType,
    executionTypeLabel: getExecutionTypeLabel(executionType ?? rawExecutionType),
  };
};

const isReshipExecution = (details?: Partial<StatusCheckReportDetails> | null): boolean =>
  Boolean(details && (Number(details.executionType) === 2 || details.isReship));

export const isPreorderReleasedStatus = (
  statusNum?: number | string | null,
  statusName?: string | null
): boolean => {
  const num =
    statusNum !== undefined && statusNum !== null && statusNum !== '' ? Number(statusNum) : NaN;
  const normalizedName = (statusName || '').trim().toUpperCase().replace(/\s+/g, '_');

  if (normalizedName === 'AWB_ASSIGNED' || normalizedName === 'STOCK_ASSIGNED') {
    return false;
  }
  if (!Number.isNaN(num)) {
    return num !== 3 && num !== 5;
  }
  if (normalizedName) {
    return true;
  }
  return false;
};

interface StatusCheckSummaryBannerProps {
  details: StatusCheckReportDetails;
  identifierInput: string;
}

export function StatusCheckSummaryBanner({
  details,
  identifierInput,
}: StatusCheckSummaryBannerProps) {
  const [executionStatusMap, setExecutionStatusMap] = React.useState<Record<number, string>>(() =>
    statusCheckReportService.getCachedExecutionStatusMap()
  );

  React.useEffect(() => {
    let active = true;
    statusCheckReportService
      .getExecutionStatusMap()
      .then((map) => {
        if (active && map) {
          setExecutionStatusMap(map);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const latestStatus = getLatestTimelineStatusDisplay(details, executionStatusMap);
  const showReship = Number(latestStatus.executionType) === 2 || isReshipExecution(details);

  const executionTypeBadgeClass = getExecutionTypeBadgeClass(latestStatus.executionType);

  return (
    <div className="space-y-3">
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 animate-in fade-in">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md shadow-amber-500/20">
            <ShieldCheck size={16} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Matched: {details.matchedValue || details.clientOrderNo || identifierInput}
              </span>
              {details.matchedField && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
                  {details.matchedField}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Client:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {details.resolvedClientName || details.clientName || 'N/A'}
              </strong>{' '}
              ({details.businessUnitName || 'B2C Unit'})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Status:
            </span>
            {renderStatusCheckBadge(
              latestStatus.executionStatus,
              latestStatus.statusName,
              details.isHold
            )}
            {showReship && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-extrabold text-[11px] border border-purple-300 dark:border-purple-800 shadow-2xs">
                <RotateCcw size={12} className="text-purple-600 dark:text-purple-400" />
                <span>Reship</span>
              </span>
            )}
            {details.isPreorder &&
              (() => {
                const released = isPreorderReleasedStatus(
                  latestStatus.executionStatus,
                  latestStatus.statusName
                );
                return (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-extrabold text-[11px] border shadow-2xs ${
                      released
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                        : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                    }`}
                  >
                    <Calendar
                      size={12}
                      className={
                        released
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-sky-600 dark:text-sky-400'
                      }
                    />
                    <span>
                      {released ? 'Preorder Released' : 'Preorder'}
                      {details.preorderDate
                        ? ` • ${formatStatusCheckDateOnly(details.preorderDate)}`
                        : ''}
                    </span>
                  </span>
                );
              })()}
          </div>

          {latestStatus.executionTypeLabel && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Execution Type:
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] border font-mono ${executionTypeBadgeClass}`}
              >
                {latestStatus.executionTypeLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      {details.isHold && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs animate-in fade-in">
          <AlertCircle size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 text-[10px] block">
              Hold Reason
            </span>
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              {details.holdReason || 'Order is currently on hold'}
            </span>
          </div>
        </div>
      )}

      {showReship && (
        <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/70 flex items-start gap-2.5 text-xs animate-in fade-in">
          <RotateCcw size={15} className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold uppercase tracking-wider text-purple-800 dark:text-purple-300 text-[10px] block">
              Reship Reason
            </span>
            <span className="font-semibold text-purple-900 dark:text-purple-200">
              {details.reshipReason || 'N/A'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

interface StatusCheckDetailsViewProps {
  details: StatusCheckReportDetails;
  loadingTimeline: boolean;
  onRefreshTimeline: () => void;
}

export function StatusCheckDetailsView({
  details,
  loadingTimeline,
  onRefreshTimeline,
}: StatusCheckDetailsViewProps) {
  const [executionStatusMap, setExecutionStatusMap] = React.useState<Record<number, string>>(() =>
    statusCheckReportService.getCachedExecutionStatusMap()
  );
  const [userNameMap, setUserNameMap] = React.useState<Record<number, string>>(() =>
    statusCheckReportService.getCachedUserNameMap()
  );

  React.useEffect(() => {
    let active = true;
    statusCheckReportService
      .getExecutionStatusMap()
      .then((map) => {
        if (active && map) setExecutionStatusMap(map);
      })
      .catch(() => {});
    statusCheckReportService
      .getUserNameMap()
      .then((map) => {
        if (active && map) setUserNameMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const latestStatus = getLatestTimelineStatusDisplay(details, executionStatusMap);
  const showReship = Number(latestStatus.executionType) === 2 || isReshipExecution(details);
  const resolveUserName = (id?: number | string | null, existingName?: string | null): string => {
    if (existingName && existingName.trim()) return existingName.trim();
    const numId = id !== null && id !== undefined && id !== '' ? Number(id) : NaN;
    if (!Number.isNaN(numId) && userNameMap[numId]) return userNameMap[numId];
    return 'N/A';
  };
  const courierLogItem = details?.timeline?.find(
    (item) => item.status === 20 || (item.remarks && item.remarks.includes('selectedService'))
  );

  const parsedCourierLog = courierLogItem
    ? parseCourierLogString(courierLogItem.remarks)
    : (() => {
        const awbEvent = details?.timeline?.find((item) => item.awbNumber || item.courierId);
        if (awbEvent) {
          return {
            status: 'ASSIGNED',
            pincode: details?.pincode || 'N/A',
            shipMode: awbEvent.shipMode || details?.shipMode || 'SURFACE',
            weight: 'N/A',
            totalQuantity: String(details?.quantity ?? details?.executionQty ?? 1),
            serviceId: awbEvent.courierServiceId ? String(awbEvent.courierServiceId) : 'N/A',
            serviceCode: 'N/A',
            serviceName: details?.courierName || 'Assigned Courier',
            todayAssignedCount: 'N/A',
            maxAssignPerDay: 'N/A',
            raw: awbEvent.remarks || '',
          };
        }
        return null;
      })();

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* 1ST SECTION: ORDER DETAILS GRID (4 CARDS) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <FileText className="text-amber-500" size={18} />
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
            1. Order Details &amp; Identifiers
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* CARD 1: IDENTIFIERS & DATES */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <FileText size={16} />
              <h3 className="text-xs font-bold uppercase tracking-wider">
                Identifiers &amp; Dates
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Client Name</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {details.resolvedClientName || details.clientName || 'N/A'}
                </span>
                {details.clientId ? (
                  <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                    (#{details.clientId})
                  </span>
                ) : null}
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Execution Ref No
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {details.executionRefNo || details.execution_ref_no || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Pack Ref No</span>
                <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                  {details.packRefNo || details.pack_ref_no || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Child Order Ref No
                </span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                  {details.childOrderRefNo || details.child_order_ref_no || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Order Ref No</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {details.orderRefNo || details.order_ref_no || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Client Order No
                </span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {details.clientOrderNo || details.client_order_no || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">PO Number</span>
                <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                  {details.poNumber || details.po_number || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Order Date</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {formatStatusCheckDate(details.orderDate) || details.orderDate || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Current Status</span>
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  {renderStatusCheckBadge(
                    latestStatus.executionStatus,
                    latestStatus.statusName,
                    details.isHold,
                    true
                  )}
                  {latestStatus.executionTypeLabel && (
                    <span
                      className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] border font-mono ${getExecutionTypeBadgeClass(latestStatus.executionType)}`}
                    >
                      {latestStatus.executionTypeLabel}
                    </span>
                  )}
                  {showReship && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-extrabold text-[10px] border border-purple-300 dark:border-purple-800 font-mono">
                      <RotateCcw size={10} />
                      <span>Reship</span>
                    </span>
                  )}
                </div>
              </div>

              {showReship && (
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Reship Reason
                  </span>
                  <span className="font-semibold text-purple-700 dark:text-purple-300">
                    {details.reshipReason || 'N/A'}
                  </span>
                </div>
              )}

              {details.isHold && (
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Hold Reason</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    {details.holdReason || 'N/A'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* CARD 2: CUSTOMER DETAILS */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <User size={16} />
              <h3 className="text-xs font-bold uppercase tracking-wider">
                Customer &amp; Shipping
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Customer Name</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {details.customerFirstName || details.customerLastName
                    ? `${details.customerFirstName || ''} ${details.customerLastName || ''}`.trim()
                    : details.person_to_deliver || 'N/A'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Mobile</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {details.mobile || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Alt Mobile</span>
                  <span className="font-mono text-slate-500">
                    {details.alternateMobile || 'N/A'}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Email</span>
                <span className="font-medium text-slate-700 dark:text-slate-300 break-all">
                  {details.email || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Full Address</span>
                {(() => {
                  const addrLines = getAddressLines(details);
                  return addrLines.length > 0 ? (
                    <div className="font-medium text-slate-700 dark:text-slate-300 space-y-0.5 leading-relaxed">
                      {addrLines.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-400">N/A</span>
                  );
                })()}
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">Landmark</span>
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {details.landmark || 'N/A'}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  City &amp; State
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {details.city || 'N/A'}, {details.state || 'N/A'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Pincode</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {details.pincode || details.zip || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Country</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {details.country || 'N/A'}
                  </span>
                </div>
              </div>

              {details.isPreorder &&
                (() => {
                  const released = isPreorderReleasedStatus(
                    latestStatus.executionStatus,
                    latestStatus.statusName
                  );
                  return (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400 font-medium block mb-1">
                        Preorder Status
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold text-[10px] border font-mono ${
                            released
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                              : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                          }`}
                        >
                          <Calendar size={10} />
                          <span>{released ? 'Preorder Released' : 'Preorder'}</span>
                        </span>
                        {details.preorderDate && (
                          <span
                            className={`font-mono font-semibold ${
                              released
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {formatStatusCheckDateOnly(details.preorderDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
            </div>
          </div>

          {/* CARD 3: PRODUCT DETAILS */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <Package size={16} />
              <h3 className="text-xs font-bold uppercase tracking-wider">Product Info</h3>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-start gap-3">
                <ProductThumbnailPreview
                  imageUrl={details.productImageUrl}
                  productId={details.productId ?? details.product_id}
                  sku={details.productCode || details.clientProductCode || details.product_code}
                  productName={
                    details.productName || details.clientProductName || details.product_name
                  }
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <span className="text-[11px] text-slate-400 font-medium block">
                      Product Name
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                      {details.productName ||
                        details.clientProductName ||
                        details.product_name ||
                        'N/A'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-medium block">
                      Product SKU Code
                    </span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {details.productCode ||
                        details.clientProductCode ||
                        details.product_code ||
                        'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-1 border-t border-slate-100 dark:border-slate-800/60 space-y-1.5">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Client Product Name
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                    {details.clientProductName || (details as any).client_product_name || 'N/A'}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Client Product Code
                  </span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {details.clientProductCode || (details as any).client_product_code || 'N/A'}
                  </span>
                </div>
              </div>

              {details.alternateProductName && (
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Alternate Product
                  </span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {details.alternateProductName}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/60">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Order Quantity
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                    {details.quantity ?? details.executionQty ?? details.order_qty ?? 1}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Invoice Price
                  </span>
                  <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatInvoicePrice(details.totalAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Cost Price</span>
                  <span className="font-mono font-extrabold text-blue-600 dark:text-blue-400">
                    {formatInvoicePrice(details.productCostPrice ?? details.costPrice)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">MRP</span>
                  <span className="font-mono font-extrabold text-slate-700 dark:text-slate-200">
                    {formatInvoicePrice(details.productMrp ?? details.mrp)}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  External Fulfillment
                </span>
                <span
                  className={`font-semibold ${
                    details.isExternalFulfillment
                      ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                      : 'text-slate-500'
                  }`}
                >
                  {details.isExternalFulfillment ? 'Yes' : 'No'}
                </span>
                {details.isExternalFulfillment && (
                  <div className="mt-1.5">
                    <span className="text-[10px] text-slate-400 font-medium block">
                      External Fulfillment Type
                    </span>
                    <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                      {details.externalFulfillmentType || 'N/A'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CARD 4: COURIER SUMMARY */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <Truck size={16} />
              <h3 className="text-xs font-bold uppercase tracking-wider">Courier Summary</h3>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Courier Partner
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {details.courierName || details.courier_name || 'Not Assigned'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Ship Mode</span>
                  <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                    {details.shipMode || details.ship_mode || 'SURFACE'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">AWB Number</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {details.awbNumber || details.courier_awb_no || 'N/A'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Courier Assigned Date
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {formatStatusCheckDate(details.courierAssignDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    AWB Assigned Date
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {formatStatusCheckDate(details.awbAssignDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">Outscan Date</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {formatStatusCheckDate(details.outscanDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 font-medium block">
                    Delivery Date
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {formatStatusCheckDate(details.deliveryDate)}
                  </span>
                </div>
              </div>

              {(() => {
                const isSplit = Boolean(details.isSplit ?? (details as any).is_split);
                const rawCount = details.splitCount ?? (details as any).split_count;
                const splitChildren = details.splitChildOrders || [];
                const displayCount =
                  isSplit && rawCount !== undefined && rawCount !== null
                    ? Number(rawCount)
                    : isSplit && splitChildren.length > 0
                      ? splitChildren.length
                      : null;

                return (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[11px] text-slate-400 font-medium block">
                          Split Status
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 mt-0.5 rounded-full text-[10px] font-extrabold border ${
                            isSplit
                              ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isSplit ? 'Yes' : 'No'}
                        </span>
                      </div>
                      {isSplit && displayCount !== null && (
                        <div>
                          <span className="text-[11px] text-slate-400 font-medium block">
                            Count
                          </span>
                          <span className="font-mono font-extrabold text-indigo-700 dark:text-indigo-300">
                            {displayCount}
                          </span>
                        </div>
                      )}
                    </div>

                    {isSplit && splitChildren.length > 0 && (
                      <div>
                        <span className="text-[11px] text-slate-400 font-medium block mb-1">
                          Split Order IDs
                        </span>
                        <div className="space-y-1">
                          {splitChildren.map((child) => {
                            const isCurrent =
                              Number(child.childOrderId) ===
                              Number(details.childOrderId ?? details.child_order_id);
                            return (
                              <div
                                key={`${child.childOrderId}-${child.childOrderRefNo}`}
                                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-[10px] font-mono ${
                                  isCurrent
                                    ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/70 text-indigo-800 dark:text-indigo-200 font-bold'
                                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <span className="truncate">
                                  {child.childOrderRefNo || `#${child.childOrderId}`}
                                </span>
                                <span className="shrink-0 text-[9px] text-slate-500 dark:text-slate-400">
                                  ID: {child.childOrderId}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* AUDIT & PROCESSING TRACKING STRIP */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-2.5 mb-3">
            <ShieldCheck size={16} className="text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Audit &amp; Processing Details
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-[11px] text-slate-400 font-medium block">Created By</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {resolveUserName(details.createdBy, details.createdByName)}
              </span>
              {details.createdBy !== null && details.createdBy !== undefined && (
                <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                  (#{details.createdBy})
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-400 font-medium block">Updated By</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {resolveUserName(details.updatedBy, details.updatedByName)}
              </span>
              {details.updatedBy !== null && details.updatedBy !== undefined && (
                <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                  (#{details.updatedBy})
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-400 font-medium block">Last Updated By</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {resolveUserName(details.lastUpdatedBy, details.lastUpdatedByName)}
              </span>
              {details.lastUpdatedBy !== null && details.lastUpdatedBy !== undefined && (
                <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                  (#{details.lastUpdatedBy})
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-400 font-medium block">
                Last Processed By
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {resolveUserName(details.lastProcessedBy, details.lastProcessedByName)}
              </span>
              {details.lastProcessedBy !== null && details.lastProcessedBy !== undefined && (
                <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                  (#{details.lastProcessedBy})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2-COLUMN ROW: TIMELINE & COURIER DETAILS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 2ND SECTION: ORDER TIMELINE */}
        <div className="space-y-4 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <Clock className="text-amber-500" size={18} />
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                2. Order Lifecycle Timeline ({details.timeline?.length || 0} Events)
              </h2>
            </div>
            <button
              type="button"
              onClick={onRefreshTimeline}
              disabled={loadingTimeline}
              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
              title="Refresh timeline from child timeline API"
            >
              <RefreshCw
                size={11}
                className={loadingTimeline ? 'animate-spin text-amber-500' : ''}
              />
              <span>Refresh</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs h-[360px] overflow-y-auto pr-3">
            {!details.timeline || details.timeline.length === 0 ? (
              <p className="text-xs text-slate-400 font-medium text-center py-12">
                No timeline events logged for this order.
              </p>
            ) : (
              <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                {details.timeline.map((event, idx) => {
                  const rawStatusCode =
                    event.executionStatus ??
                    (typeof event.status === 'number' ? event.status : null);
                  const statusCode =
                    rawStatusCode !== null &&
                    rawStatusCode !== undefined &&
                    !Number.isNaN(Number(rawStatusCode))
                      ? Number(rawStatusCode)
                      : null;
                  const statusName =
                    (statusCode !== null ? executionStatusMap[statusCode] : null) ||
                    event.statusName ||
                    event.actionName ||
                    null;

                  const rawExecType = event.executionType ?? null;
                  const execType =
                    rawExecType !== null &&
                    rawExecType !== undefined &&
                    !Number.isNaN(Number(rawExecType))
                      ? Number(rawExecType)
                      : null;
                  const execTypeLabel = getExecutionTypeLabel(execType ?? rawExecType);
                  const isReship = execType === 2;

                  const processedById = event.createdBy ?? event.updatedBy ?? null;
                  const resolvedProcessedName = resolveUserName(
                    processedById,
                    event.createdByName || event.updatedByName
                  );
                  const hasProcessedName = resolvedProcessedName !== 'N/A';

                  return (
                    <div key={event.id || idx} className="relative group">
                      <div
                        className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full ${
                          isReship ? 'bg-purple-600' : 'bg-amber-500'
                        } text-white flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-md`}
                      >
                        {isReship ? <RotateCcw size={11} /> : <CheckCircle2 size={12} />}
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 border border-slate-100 dark:border-slate-800 space-y-2 hover:border-amber-500/40 transition-all">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderStatusCheckBadge(statusCode, statusName, false, true)}

                            {execTypeLabel && (
                              <span
                                className={`px-2 py-0.5 rounded-full border font-mono font-extrabold text-[10px] ${getExecutionTypeBadgeClass(execType)}`}
                              >
                                Execution Type: {execTypeLabel}
                              </span>
                            )}

                            {isReship && event.executionId && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-mono font-extrabold text-[10px] border border-purple-200 dark:border-purple-800">
                                Reship #{event.executionId}
                              </span>
                            )}
                          </div>

                          <span className="text-[11px] font-mono text-slate-400 shrink-0">
                            {formatStatusCheckDate(event.actionTime || event.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {event.remarks?.startsWith('{')
                            ? 'Courier Service Assignment Executed'
                            : event.remarks ||
                              event.reason ||
                              event.actionName ||
                              statusName ||
                              `Lifecycle Status ${statusCode ?? event.status ?? ''}`}
                        </p>

                        {event.reason && event.reason !== event.remarks && (
                          <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                            Reason: {event.reason}
                          </p>
                        )}

                        {!event.remarks?.startsWith('{') &&
                          event.remarks &&
                          event.remarks !== event.reason &&
                          event.actionName &&
                          event.actionName !== event.remarks && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              Action: {event.actionName}
                            </p>
                          )}

                        {(event.awbNumber ||
                          event.packRefNo ||
                          event.reversePickupRefNo ||
                          event.shipMode ||
                          event.courierAssignBatchNo ||
                          event.actionSource) && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {event.awbNumber && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 font-mono font-bold text-[10px] border border-purple-200 dark:border-purple-800">
                                AWB: {event.awbNumber}
                              </span>
                            )}
                            {event.packRefNo && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-mono font-bold text-[10px] border border-amber-200 dark:border-amber-800">
                                Pack: {event.packRefNo}
                              </span>
                            )}
                            {event.reversePickupRefNo && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950/80 text-orange-800 dark:text-orange-300 font-mono font-bold text-[10px] border border-orange-200 dark:border-orange-800">
                                Reverse Pickup: {event.reversePickupRefNo}
                              </span>
                            )}
                            {event.shipMode && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 font-mono font-bold text-[10px] border border-sky-200 dark:border-sky-800">
                                {event.shipMode}
                              </span>
                            )}
                            {event.courierAssignBatchNo && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700/80 text-slate-700 dark:text-slate-300 font-mono font-bold text-[10px]">
                                Batch: {event.courierAssignBatchNo}
                              </span>
                            )}
                            {event.actionSource && (
                              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                                via {event.actionSource}
                              </span>
                            )}
                          </div>
                        )}

                        {(processedById !== null && processedById !== undefined) || event.id ? (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Processed By:{' '}
                              {hasProcessedName ? (
                                <>
                                  <strong className="font-sans text-slate-700 dark:text-slate-200">
                                    {resolvedProcessedName}
                                  </strong>{' '}
                                  {processedById !== null && processedById !== undefined && (
                                    <span>(#{processedById})</span>
                                  )}
                                </>
                              ) : processedById !== null && processedById !== undefined ? (
                                <strong>User ID: #{processedById}</strong>
                              ) : (
                                <strong>N/A</strong>
                              )}
                            </span>
                            {event.id !== null && event.id !== undefined && (
                              <span>
                                Event ID: <strong>#{event.id}</strong>
                              </span>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 3RD SECTION: COURIER DETAILS */}
        <div className="space-y-4 flex flex-col">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <Truck className="text-purple-500" size={18} />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              3. Courier Assignment Details &amp; Logistics Rules
            </h2>
          </div>

          {parsedCourierLog ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-2xs h-[360px] flex flex-col justify-between space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Assignment Status
                  </span>
                  <div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-xs">
                      <CheckCircle2 size={12} /> {parsedCourierLog.status}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Courier Service
                  </span>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 font-mono">
                    {parsedCourierLog.serviceName} ({parsedCourierLog.serviceCode})
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Ship Mode / Pincode
                  </span>
                  <p className="text-xs font-bold text-purple-600 dark:text-purple-400 font-mono">
                    {parsedCourierLog.shipMode} • {parsedCourierLog.pincode}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Assigned Today
                  </span>
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400 font-mono">
                    {parsedCourierLog.todayAssignedCount} Packages
                  </p>
                </div>
              </div>

              <div className="bg-purple-50/50 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/50 rounded-2xl p-4 text-xs space-y-1 text-slate-600 dark:text-slate-300 font-medium">
                <div className="flex justify-between items-center">
                  <span>Chargeable Weight:</span>
                  <strong className="font-mono text-purple-700 dark:text-purple-300">
                    {parsedCourierLog.weight}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span>Total Package Quantity:</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-100">
                    {parsedCourierLog.totalQuantity}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span>Service ID:</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-100">
                    #{parsedCourierLog.serviceId}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 h-[360px] flex items-center justify-center text-xs text-slate-400 font-medium">
              No automated courier assignment log payload found in order history yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
