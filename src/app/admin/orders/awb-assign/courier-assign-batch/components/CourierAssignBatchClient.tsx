'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Truck,
  RefreshCw,
  Search,
  X,
  Loader2,
  Zap,
  PackageCheck,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EligibleCourier,
  AwbBatchJobResponseData,
} from '@/types/courierAssignBatch';
import { AwbBatchJobItem } from '@/types/awbBatchJobs';
import { courierAssignBatchService } from '@/services/courierAssignBatch.service';
import { awbBatchJobsService } from '@/services/awbBatchJobs.service';
import { getMediaViewUrl } from '@/services/mediaApi';
import ImageModal from '@/app/admin/components/ImageModal';

const ACTIVE_AWB_JOBS_STORAGE_KEY = 'lakee_active_awb_jobs';

// Helper to determine if a job has completed
const isJobCompleted = (status?: string | null): boolean => {
  if (!status) return false;
  const s = status.toUpperCase().trim();
  return (
    s === 'COMPLETED' ||
    s === 'ABORTED' ||
    s === 'FAILED' ||
    s === 'CANCELLED' ||
    s === 'SUCCESS'
  );
};

// Helper to determine if a job is still actively running or queued
const isJobActive = (status?: string | null): boolean => {
  if (!status) return false;
  return !isJobCompleted(status);
};

// Helper to format today's date in local YYYY-MM-DD
const getTodayDateStr = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Local storage helpers to persist active job IDs across page refreshes
const loadActiveJobsFromStorage = (): Record<number, string> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ACTIVE_AWB_JOBS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveActiveJobToStorage = (courierServiceId: number, jobId: string) => {
  if (typeof window === 'undefined') return;
  try {
    const current = loadActiveJobsFromStorage();
    current[courierServiceId] = jobId;
    localStorage.setItem(ACTIVE_AWB_JOBS_STORAGE_KEY, JSON.stringify(current));
  } catch (e) {
    console.warn('[CourierAssignBatch] Failed to save active job to storage', e);
  }
};

const removeActiveJobFromStorage = (courierServiceId: number) => {
  if (typeof window === 'undefined') return;
  try {
    const current = loadActiveJobsFromStorage();
    delete current[courierServiceId];
    localStorage.setItem(ACTIVE_AWB_JOBS_STORAGE_KEY, JSON.stringify(current));
  } catch (e) {
    console.warn('[CourierAssignBatch] Failed to remove active job from storage', e);
  }
};

export const CourierAssignBatchClient: React.FC = () => {
  // Data States
  const [eligibleCouriers, setEligibleCouriers] = useState<EligibleCourier[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Logo Preview & Failed Logos
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<number, boolean>>({});

  // Action Submission State (during the immediate POST call)
  const [submittingCourierId, setSubmittingCourierId] = useState<number | null>(null);

  // Active AWB background jobs mapped by courierServiceId
  const [activeJobs, setActiveJobs] = useState<Record<number, AwbBatchJobItem>>({});

  // Job Submission Result Modal State
  const [jobResultModalData, setJobResultModalData] = useState<AwbBatchJobResponseData | null>(null);
  const [showJobModal, setShowJobModal] = useState<boolean>(false);

  // Fetch Eligible Couriers
  const fetchEligibleCouriers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await courierAssignBatchService.getEligibleCouriers();
      setEligibleCouriers(data || []);
      setFailedLogos({});
    } catch (err: any) {
      console.error('Error fetching eligible couriers:', err);
      toast.error('Failed to load eligible couriers for AWB assignment');
      setEligibleCouriers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEligibleCouriers();
  }, [fetchEligibleCouriers]);

  // Sync ongoing jobs from GET /order/execution/awb-assignment/job/list
  const syncActiveJobsFromApi = useCallback(async () => {
    try {
      const todayStr = getTodayDateStr();
      const jobList = await awbBatchJobsService.getAwbBatchJobs({
        fromDate: todayStr,
        toDate: todayStr,
      });

      if (Array.isArray(jobList)) {
        const ongoingJobs = jobList.filter((j) => isJobActive(j.status) && !j.completedAt);
        if (ongoingJobs.length > 0) {
          setActiveJobs((prev) => {
            const next = { ...prev };
            ongoingJobs.forEach((j) => {
              if (j.courierServiceId) {
                next[j.courierServiceId] = j;
                saveActiveJobToStorage(j.courierServiceId, j.jobId);
              }
            });
            return next;
          });
        }
      }
    } catch (err) {
      console.warn('[CourierAssignBatch] Could not sync active jobs list from API:', err);
    }
  }, []);

  // On mount: restore active jobs from localStorage and verify them against GET /order/execution/awb-assignment/job/{jobId}/status
  useEffect(() => {
    const stored = loadActiveJobsFromStorage();
    const entries = Object.entries(stored);

    if (entries.length > 0) {
      entries.forEach(async ([serviceIdStr, jobId]) => {
        const serviceId = Number(serviceIdStr);
        if (!serviceId || !jobId) return;

        try {
          const jobStatus = await awbBatchJobsService.getJobStatus(jobId);
          if (jobStatus && isJobActive(jobStatus.status) && !jobStatus.completedAt) {
            setActiveJobs((prev) => ({
              ...prev,
              [serviceId]: jobStatus,
            }));
          } else {
            removeActiveJobFromStorage(serviceId);
          }
        } catch {
          removeActiveJobFromStorage(serviceId);
        }
      });
    }

    syncActiveJobsFromApi();
  }, [syncActiveJobsFromApi]);

  // Polling for active jobs every 3 seconds using GET /order/execution/awb-assignment/job/{jobId}/status
  useEffect(() => {
    const runningJobs = Object.values(activeJobs).filter(
      (job) => job && isJobActive(job.status) && !job.completedAt
    );
    if (runningJobs.length === 0) return;

    const interval = setInterval(async () => {
      for (const job of runningJobs) {
        try {
          const updated = await awbBatchJobsService.getJobStatus(job.jobId);
          if (updated) {
            const isFinished = isJobCompleted(updated.status) || !!updated.completedAt;

            if (isFinished) {
              // Job has finished (COMPLETED / ABORTED / FAILED)
              setActiveJobs((prev) => {
                const next = { ...prev };
                delete next[job.courierServiceId];
                return next;
              });
              removeActiveJobFromStorage(job.courierServiceId);

              if (updated.status === 'COMPLETED') {
                toast.success(
                  `AWB Job ${job.jobId} for ${job.courierServiceName} completed! (Success: ${updated.successCount || 0}, Failed: ${updated.failedCount || 0})`
                );
              } else if (updated.status === 'ABORTED') {
                toast.warning(`AWB Job ${job.jobId} was aborted.`);
              } else {
                toast.info(`AWB Job ${job.jobId} finished (${updated.status})`);
              }

              // Re-fetch eligible couriers to refresh pending AWB count
              fetchEligibleCouriers();
            } else {
              // Job still running: update status and progress percentage
              setActiveJobs((prev) => ({
                ...prev,
                [job.courierServiceId]: {
                  ...prev[job.courierServiceId],
                  ...updated,
                },
              }));
            }
          }
        } catch (pollErr) {
          console.warn(`[CourierAssignBatch] Error polling status for job ${job.jobId}:`, pollErr);
        }
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activeJobs, fetchEligibleCouriers]);

  // Combined Refresh Handler for couriers and jobs
  const handleRefresh = useCallback(() => {
    fetchEligibleCouriers();
    syncActiveJobsFromApi();
  }, [fetchEligibleCouriers, syncActiveJobsFromApi]);

  // Filtered List
  const filteredCouriers = useMemo(() => {
    if (!searchQuery.trim()) return eligibleCouriers;
    const q = searchQuery.toLowerCase().trim();
    return eligibleCouriers.filter(
      (c) =>
        c.courierCode.toLowerCase().includes(q) ||
        c.courierServiceName.toLowerCase().includes(q) ||
        (c.courierPartnerName && c.courierPartnerName.toLowerCase().includes(q))
    );
  }, [eligibleCouriers, searchQuery]);

  // Stats Counters
  const totalPendingAwbs = useMemo(
    () => eligibleCouriers.reduce((sum, item) => sum + (item.pendingAwbCount || 0), 0),
    [eligibleCouriers]
  );

  // Helper to derive fallback shipMode from courier code or name if serviceType is missing
  const extractShipMode = (courierCode: string = '', courierName: string = ''): string => {
    const combined = `${courierCode} ${courierName}`.toUpperCase();
    if (
      combined.includes('_DP') ||
      combined.includes(' DP') ||
      combined.includes('DELHIVERY DP') ||
      combined === 'DP'
    ) {
      return 'DP';
    }
    if (combined.includes('AIR') || combined.includes('EXPRESS')) return 'AIR';
    return 'SURFACE';
  };

  // Submit Job Handler
  const handleJobSubmit = async (courier: EligibleCourier) => {
    setSubmittingCourierId(courier.courierServiceId);

    const actionText = courier.hasPreAllottedAwb ? 'Assigning Pre-AWBs' : 'Generating AWBs';
    const toastId = toast.loading(`${actionText} for ${courier.courierServiceName}...`);

    try {
      // 1. First priority: Use serviceType if already present on the courier object
      let shipMode = courier.serviceType;

      // 2. Second priority: If not present, query GET /courier/services/{courierServiceId} directly
      if (!shipMode) {
        try {
          const serviceDetail = await courierAssignBatchService.getCourierServiceById(courier.courierServiceId);
          if (serviceDetail?.serviceType) {
            shipMode = serviceDetail.serviceType;
          }
        } catch (detailErr) {
          console.warn('[CourierAssignBatch] Error fetching service detail:', detailErr);
        }
      }

      // 3. Third priority: Derive from courierCode / courierServiceName
      if (!shipMode) {
        shipMode = extractShipMode(courier.courierCode, courier.courierServiceName);
      }

      console.log('🚀 [AWB Batch Job Submit] Payload:', {
        courierServiceId: courier.courierServiceId,
        shipMode,
      });

      const jobData = await courierAssignBatchService.submitAwbBatchJob({
        courierServiceId: courier.courierServiceId,
        shipMode,
      });

      // Register active job immediately so button gets disabled and starts polling
      if (jobData?.jobId) {
        const newJob: AwbBatchJobItem = {
          jobId: jobData.jobId,
          courierServiceId: courier.courierServiceId,
          courierServiceName: jobData.courierServiceName || courier.courierServiceName,
          shipMode: jobData.shipMode || shipMode,
          status: jobData.status || 'IN_PROGRESS',
          totalCount: jobData.totalCount ?? courier.pendingAwbCount,
          processedCount: jobData.processedCount || 0,
          successCount: jobData.successCount || 0,
          failedCount: jobData.failedCount || 0,
          progressPercentage: jobData.progressPercentage || 0,
          startedAt: jobData.startedAt || new Date().toISOString(),
          completedAt: jobData.completedAt || null,
        };

        setActiveJobs((prev) => ({
          ...prev,
          [courier.courierServiceId]: newJob,
        }));
        saveActiveJobToStorage(courier.courierServiceId, jobData.jobId);
      }

      toast.success(`Job ${jobData.jobId || 'submitted'} successfully!`, { id: toastId });
      setJobResultModalData(jobData);
      setShowJobModal(true);

      // Refresh list to update pending counts
      fetchEligibleCouriers();
    } catch (err: any) {
      console.error('Submit AWB Job Error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to submit AWB batch job', {
        id: toastId,
      });
    } finally {
      setSubmittingCourierId(null);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Control Bar: Search, Simple Text Stats, and Refresh Button */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courier code or service name..."
            className="w-full pl-10 pr-9 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Simple Text Stats & Refresh Button */}
        <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 font-medium">
            <span>
              Eligible Couriers: <strong className="text-slate-900 dark:text-white font-bold">{eligibleCouriers.length}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              Total Pending AWBs: <strong className="text-amber-600 dark:text-amber-400 font-bold">{totalPendingAwbs}</strong>
            </span>
          </div>

          <button
            onClick={handleRefresh}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all shadow-2xs cursor-pointer"
            title="Refresh Eligible Couriers & Active Jobs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-[var(--primary)]' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* List Table Section */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="p-4 w-14 text-center">S.No</th>
                <th className="p-4 w-20 text-center">Courier Logo</th>
                <th className="p-4">Courier Code</th>
                <th className="p-4">Courier Name</th>
                <th className="p-4 text-center">Pending Assign</th>
                <th className="p-4 text-center">Available Pre-AWBs</th>
                <th className="p-4 text-center w-52">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
                      <span className="text-xs font-semibold">Loading Eligible Couriers...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredCouriers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Truck size={36} className="text-slate-300 dark:text-slate-700" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Eligible Couriers Found</p>
                      <p className="text-xs text-slate-400">
                        {searchQuery
                          ? 'No couriers match your search query.'
                          : 'There are currently no orders pending AWB assignment.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCouriers.map((courier, index) => {
                  const isSubmitting = submittingCourierId === courier.courierServiceId;
                  const activeJob = activeJobs[courier.courierServiceId];
                  const isJobRunning = Boolean(
                    activeJob && isJobActive(activeJob.status) && !activeJob.completedAt
                  );
                  const finalLogo = courier.logoUrl ? getMediaViewUrl(courier.logoUrl) : '';
                  const hasLogo = Boolean(finalLogo && !failedLogos[courier.courierServiceId]);

                  return (
                    <tr
                      key={courier.courierServiceId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* S.No */}
                      <td className="p-4 text-center font-bold text-slate-400">{index + 1}</td>

                      {/* Courier Logo */}
                      <td className="p-4 text-center">
                        {hasLogo ? (
                          <button
                            type="button"
                            onClick={() => setLogoPreview(finalLogo)}
                            className="group/img relative w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center mx-auto overflow-hidden hover:ring-2 hover:ring-[var(--primary)]/50 transition-all cursor-zoom-in shadow-2xs"
                            title={`Click to view full logo (${courier.courierPartnerName || courier.courierServiceName})`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={finalLogo}
                              alt={courier.courierPartnerName || courier.courierServiceName}
                              className="max-h-full max-w-full object-contain transition-transform group-hover/img:scale-110"
                              onError={() =>
                                setFailedLogos((prev) => ({
                                  ...prev,
                                  [courier.courierServiceId]: true,
                                }))
                              }
                            />
                          </button>
                        ) : (
                          <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1 flex items-center justify-center mx-auto text-slate-400">
                            <Truck size={18} />
                          </div>
                        )}
                      </td>

                      {/* Courier Code */}
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-block border border-slate-200 dark:border-slate-700">
                          {courier.courierCode}
                        </span>
                      </td>

                      {/* Courier Name */}
                      <td className="p-4">
                        <div className="font-bold text-slate-800 dark:text-white">
                          {courier.courierServiceName}
                        </div>
                        {courier.courierPartnerName &&
                          courier.courierPartnerName.toLowerCase() !==
                            courier.courierServiceName.toLowerCase() && (
                            <div className="text-[11px] text-slate-400 font-medium">
                              Partner: {courier.courierPartnerName}
                            </div>
                          )}
                      </td>

                      {/* Pending Assign */}
                      <td className="p-4 text-center">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50">
                          {courier.pendingAwbCount}
                        </span>
                      </td>

                      {/* Available Pre-AWBs */}
                      <td className="p-4 text-center">
                        {courier.hasPreAllottedAwb ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50">
                            <ShieldCheck size={13} />
                            {courier.availablePreAllottedCount} available
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-400">
                            None
                          </span>
                        )}
                      </td>

                      {/* Action Button */}
                      <td className="p-4 text-center">
                        {isJobRunning && activeJob ? (
                          <div className="flex flex-col items-center gap-1.5 w-full">
                            <button
                              type="button"
                              disabled={true}
                              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-amber-500/90 dark:bg-amber-600/90 text-white text-xs font-bold rounded-xl shadow-xs cursor-not-allowed opacity-90 transition-all select-none"
                              title={`AWB Job #${activeJob.jobId} is currently ${activeJob.status}. Processed: ${activeJob.processedCount || 0} of ${activeJob.totalCount || 0}`}
                            >
                              <Loader2 size={14} className="animate-spin shrink-0" />
                              <span className="truncate">
                                {activeJob.progressPercentage != null && activeJob.progressPercentage > 0
                                  ? `In Progress (${activeJob.progressPercentage}%)`
                                  : 'Job In Progress...'}
                              </span>
                            </button>
                            <div className="flex items-center justify-between w-full text-[10px] text-slate-400 px-0.5">
                              <span
                                className="font-mono text-slate-500 dark:text-slate-400 font-semibold truncate max-w-[100px]"
                                title={activeJob.jobId}
                              >
                                #{activeJob.jobId}
                              </span>
                              <a
                                href="/admin/orders/reports/awb-batch-jobs"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 font-medium shrink-0 cursor-pointer"
                                title="View in AWB Batch Jobs Report"
                              >
                                <span>View Job</span>
                                <ExternalLink size={10} />
                              </a>
                            </div>
                          </div>
                        ) : courier.hasPreAllottedAwb ? (
                          <button
                            onClick={() => handleJobSubmit(courier)}
                            disabled={isSubmitting || isJobRunning || courier.pendingAwbCount === 0}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <PackageCheck size={14} />
                                Assign Pre-AWB
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleJobSubmit(courier)}
                            disabled={isSubmitting || isJobRunning || courier.pendingAwbCount === 0}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed hover:opacity-95"
                            style={{ backgroundColor: 'var(--primary)' }}
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <Zap size={14} />
                                Generate AWB
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* AWB Batch Job Submission Confirmation Modal */}
      {showJobModal && jobResultModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl">
                <ShieldCheck size={28} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  AWB Assignment Job Started
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Batch background job submitted
                </p>
              </div>
            </div>

            <div className="space-y-3 bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-400 font-medium">Job ID</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {jobResultModalData.jobId}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-400 font-medium">Service Name</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                  {jobResultModalData.courierServiceName}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-400 font-medium">Ship Mode</span>
                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-bold">
                  {jobResultModalData.shipMode}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-400 font-medium">Status</span>
                <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 font-bold">
                  {jobResultModalData.status}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Total Orders to Assign</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                  {jobResultModalData.totalCount}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-2">
              <a
                href="/admin/orders/reports/awb-batch-jobs"
                className="w-full sm:flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors text-center cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>View Jobs Report</span>
                <ExternalLink size={13} />
              </a>
              <button
                type="button"
                onClick={() => setShowJobModal(false)}
                className="w-full sm:flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer text-center"
              >
                Close & View Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Logo Preview Modal */}
      {logoPreview && (
        <ImageModal
          src={logoPreview}
          alt="Courier Logo Preview"
          onClose={() => setLogoPreview(null)}
        />
      )}
    </div>
  );
};

export default CourierAssignBatchClient;
