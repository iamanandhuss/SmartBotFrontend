import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { apiGet, apiPost } from '../../services/api.client';
import { AiReviewItem, AttendanceEventType } from '../../types';
import { Employee } from '../../types';
import toast from 'react-hot-toast';

export default function AdminReviewPage() {
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [employeeSelection, setEmployeeSelection] = useState<Record<string, string>>({});
  const [corrections, setCorrections] = useState<Record<string, { eventType: AttendanceEventType; timeText: string }>>({});
  const qc = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ['admin-review', statusFilter],
    queryFn: () => apiGet<AiReviewItem[]>('/admin-review', { status: statusFilter, limit: 50 }),
    staleTime: 30_000,
  });
  const { data: employees } = useQuery({
    queryKey: ['active-employees-for-review'],
    queryFn: () => apiGet<Employee[]>('/employees', { isActive: true, limit: 100 }),
  });

  const linkEmployeeMutation = useMutation({
    mutationFn: (params: { id: string; employeeId: string }) =>
      apiPost(`/admin-review/${params.id}/link-employee`, { employeeId: params.employeeId }),
    onSuccess: () => {
      toast.success('Telegram sender linked');
      qc.invalidateQueries({ queryKey: ['admin-review'] });
    },
    onError: () => toast.error('Failed to link sender'),
  });

  const approveMutation = useMutation({
    mutationFn: (params: { id: string; eventType: AttendanceEventType; timeText?: string; note?: string }) =>
      apiPost(`/admin-review/${params.id}/approve`, {
        eventType: params.eventType,
        timeText: params.timeText || undefined,
        note: params.note,
      }),
    onSuccess: () => {
      toast.success('Review item approved');
      qc.invalidateQueries({ queryKey: ['admin-review'] });
    },
    onError: () => toast.error('Failed to approve'),
  });

  const rejectMutation = useMutation({
    mutationFn: (params: { id: string; note?: string }) =>
      apiPost(`/admin-review/${params.id}/reject`, { note: params.note }),
    onSuccess: () => {
      toast.success('Review item rejected');
      qc.invalidateQueries({ queryKey: ['admin-review'] });
    },
    onError: () => toast.error('Failed to reject'),
  });

  const reprocessMutation = useMutation({
    mutationFn: () =>
      apiPost<{ checked: number; resolved: number; remaining: number }>('/admin-review/reprocess-pending'),
    onSuccess: (res) => {
      if (res.resolved > 0) {
        toast.success(`Resolved ${res.resolved} of ${res.checked} pending item(s)`);
      } else {
        toast(`No additional items could be auto-resolved (${res.remaining} pending)`);
      }
      qc.invalidateQueries({ queryKey: ['admin-review'] });
      qc.invalidateQueries({ queryKey: ['attendance-daily'] });
      qc.invalidateQueries({ queryKey: ['attendance-employee'] });
    },
    onError: () => toast.error('Failed to re-parse pending items'),
  });

  const reviewList = (items as unknown as AiReviewItem[]) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Review Queue</h1>
          <p className="text-sm text-gray-500">Review low-confidence AI attendance parses</p>
        </div>
        <button
          type="button"
          onClick={() => reprocessMutation.mutate()}
          disabled={reprocessMutation.isPending}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 text-xs font-semibold shadow-sm transition self-start sm:self-auto"
        >
          <RefreshCw size={14} className={reprocessMutation.isPending ? 'animate-spin' : ''} />
          <span>{reprocessMutation.isPending ? 'Re-parsing...' : 'Re-parse Pending'}</span>
        </button>
      </div>

      {/* Filter */}
      <div className="card p-3 sm:p-4">
        <div className="flex flex-wrap gap-2">
          {['PENDING', 'APPROVED', 'REJECTED'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`flex-1 sm:flex-none px-4 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Items list */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400">Loading...</div>
        ) : reviewList.length === 0 ? (
          <div className="card text-center py-16 text-gray-400">
            <AlertTriangle size={32} className="mx-auto mb-3 text-gray-300" />
            No items in queue
          </div>
        ) : (
          reviewList.map((item) => (
            <div key={item.id} className="card">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded font-medium">
                      Confidence: {(item.aiConfidence * 100).toFixed(0)}%
                    </span>
                    <span className="text-xs text-gray-400">
                      {format(new Date(item.createdAt), 'MMM d, yyyy HH:mm')}
                    </span>
                    {item.telegramMessage.employee && (
                      <span className="text-xs font-medium text-gray-600">
                        {item.telegramMessage.employee.name}
                      </span>
                    )}
                    {!item.telegramMessage.employee && (
                      <span className="text-xs font-medium text-red-600">
                        Unlinked Telegram user {item.telegramMessage.telegramUserId}
                      </span>
                    )}
                  </div>

                  <blockquote className="border-l-4 border-gray-200 pl-3 text-gray-700 italic text-sm mb-3">
                    "{item.rawText}"
                  </blockquote>

                  <div className="text-xs text-gray-500 space-y-1">
                    <div><span className="font-medium">AI parsed as:</span> {(item.aiResponseJson as any).eventType}</div>
                    <div><span className="font-medium">Reason:</span> {item.failReason}</div>
                    <div><span className="font-medium">AI reasoning:</span> {(item.aiResponseJson as any).reasoning}</div>
                  </div>
                </div>

                {item.status === 'PENDING' && (
                  <div className="flex flex-col gap-2 w-full lg:w-64 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-gray-100">
                    {!item.telegramMessage.employee && (
                      <div className="flex gap-1">
                        <select
                          aria-label="Link Telegram user to employee"
                          className="input text-xs"
                          value={employeeSelection[item.id] ?? ''}
                          onChange={(event) => setEmployeeSelection({ ...employeeSelection, [item.id]: event.target.value })}
                        >
                          <option value="">Select employee</option>
                          {(employees ?? []).map((employee) => (
                            <option key={employee.id} value={employee.id}>{employee.name} ({employee.employeeCode})</option>
                          ))}
                        </select>
                        <button
                          disabled={!employeeSelection[item.id] || linkEmployeeMutation.isPending}
                          onClick={() => linkEmployeeMutation.mutate({ id: item.id, employeeId: employeeSelection[item.id] })}
                          className="px-3 py-1.5 bg-brand-50 text-brand-700 border border-brand-200 rounded-lg text-xs font-medium disabled:opacity-50"
                        >Link</button>
                      </div>
                    )}
                    <select
                      aria-label="Correct event type"
                      className="input text-xs"
                      value={corrections[item.id]?.eventType ?? String((item.aiResponseJson as any).eventType ?? 'CHECK_IN')}
                      onChange={(event) => setCorrections({
                        ...corrections,
                        [item.id]: {
                          eventType: event.target.value as AttendanceEventType,
                          timeText: corrections[item.id]?.timeText ?? String((item.aiResponseJson as any).timeText ?? ''),
                        },
                      })}
                    >
                      {(['CHECK_IN', 'CHECK_OUT', 'LEAVE', 'PERMISSION_EARLY_OUT', 'PERMISSION_LATE_IN', 'PERMISSION_ABSENCE'] as AttendanceEventType[]).map((eventType) => (
                        <option key={eventType} value={eventType}>{eventType.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                    <input
                      type="time"
                      aria-label="Correct attendance time"
                      className="input text-xs"
                      value={corrections[item.id]?.timeText ?? String((item.aiResponseJson as any).timeText ?? '')}
                      onChange={(event) => setCorrections({
                        ...corrections,
                        [item.id]: {
                          eventType: corrections[item.id]?.eventType ?? String((item.aiResponseJson as any).eventType ?? 'CHECK_IN') as AttendanceEventType,
                          timeText: event.target.value,
                        },
                      })}
                    />
                    <button
                      disabled={!item.telegramMessage.employee}
                      onClick={() =>
                        approveMutation.mutate({
                          id: item.id,
                          eventType: corrections[item.id]?.eventType ?? String((item.aiResponseJson as any).eventType ?? 'CHECK_IN') as AttendanceEventType,
                          timeText: corrections[item.id]?.timeText ?? String((item.aiResponseJson as any).timeText ?? ''),
                        })
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700
                                 border border-green-200 rounded-lg text-xs font-medium hover:bg-green-100 disabled:opacity-50"
                    >
                      <CheckCircle size={12} /> Approve as-is
                    </button>
                    <button
                      onClick={() => rejectMutation.mutate({ id: item.id })}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700
                                 border border-red-200 rounded-lg text-xs font-medium hover:bg-red-100"
                    >
                      <XCircle size={12} /> Reject
                    </button>
                  </div>
                )}

                {item.status !== 'PENDING' && (
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    item.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {item.status}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
