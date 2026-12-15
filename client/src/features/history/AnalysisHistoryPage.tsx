import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  History,
  ExternalLink,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ScanEye,
} from 'lucide-react';
import { analysisService } from '../../services/analysisService';
import type { Patient, SavedAnalysis } from '../../types';
import { Card, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDateTime,
  formatStageLabel,
  getRiskTone,
} from '../../utils/formatters';

export function AnalysisHistoryPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [analyses, setAnalyses] = useState<SavedAnalysis[]>([]);
  const [search, setSearch] = useState('');
  const [classification, setClassification] = useState('');
  const [stage, setStage] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'cdr'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingTarget, setDeletingTarget] = useState<SavedAnalysis | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analysisService.list({
        search: search.trim() || undefined,
        classification: classification || undefined,
        stage: stage || undefined,
        sortBy,
        sortOrder,
        page,
        limit: 10,
      });
      setAnalyses(res.analyses);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load analysis history'));
    } finally {
      setLoading(false);
    }
  }, [search, classification, stage, sortBy, sortOrder, page]);

  useEffect(() => {
    const timer = setTimeout(fetchHistory, 200);
    return () => clearTimeout(timer);
  }, [fetchHistory]);

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await analysisService.remove(deletingTarget._id);
      showToast('Analysis report deleted');
      setDeletingTarget(null);
      await fetchHistory();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete report'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Analysis History</h2>
          <p className="text-sm text-slate-500">
            Search, filter, and review saved retinal screening reports ({total} total)
          </p>
        </div>
        <Button icon={<ScanEye className="h-4 w-4" />} onClick={() => navigate('/analysis')}>
          New Screening
        </Button>
      </div>

      {/* Filters & Sorting */}
      <Card>
        <CardBody className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search patient name or ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={classification}
            onChange={(e) => {
              setPage(1);
              setClassification(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="">All Classifications</option>
            <option value="Glaucoma">Glaucoma</option>
            <option value="Healthy">Healthy</option>
          </select>

          <select
            value={stage}
            onChange={(e) => {
              setPage(1);
              setStage(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="">All Stages</option>
            <option value="normal">Normal</option>
            <option value="early_glucoma">Early</option>
            <option value="advanced_glucoma">Advanced</option>
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':') as ['date' | 'cdr', 'asc' | 'desc'];
              setPage(1);
              setSortBy(field);
              setSortOrder(dir);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="date:desc">Date: Newest First</option>
            <option value="date:asc">Date: Oldest First</option>
            <option value="cdr:desc">CDR: Highest First</option>
            <option value="cdr:asc">CDR: Lowest First</option>
          </select>
        </CardBody>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading analysis history..." />
      ) : error ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-rose-600">{error}</CardBody>
        </Card>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No analyses found"
          description={
            search || classification || stage
              ? 'No reports match the active filters.'
              : 'Complete a glaucoma screening and save it to a patient to build your analysis history.'
          }
          action={
            <Button size="sm" onClick={() => navigate('/analysis')}>
              Run Glaucoma Analysis
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3.5">Patient</th>
                  <th className="px-4 py-3.5">Analysis Date</th>
                  <th className="px-4 py-3.5">Classification</th>
                  <th className="px-4 py-3.5">Advanced Stage</th>
                  <th className="px-4 py-3.5">CDR</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analyses.map((item) => {
                  const patient =
                    typeof item.patientId === 'object' ? (item.patientId as Patient) : null;
                  const cls = formatClassificationLabel(item.classificationResult?.predictedClass);
                  const stg = formatStageLabel(item.advancedClassificationResult?.predictedClass);
                  return (
                    <tr key={item._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        {patient ? (
                          <Link
                            to={`/ehr/${patient._id}`}
                            className="font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {patient.patientName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-900">Patient</span>
                        )}
                        <p className="text-xs text-slate-500">{patient?.patientCode || ''}</p>
                      </td>
                      <td className="px-4 py-4 text-slate-600">
                        {formatDateTime(item.analysisDate)}
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          tone={
                            getRiskTone(cls) === 'healthy'
                              ? 'healthy'
                              : getRiskTone(cls) === 'danger'
                                ? 'danger'
                                : 'neutral'
                          }
                        >
                          {cls}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          tone={
                            getRiskTone(stg) === 'healthy'
                              ? 'healthy'
                              : getRiskTone(stg) === 'warning'
                                ? 'warning'
                                : getRiskTone(stg) === 'danger'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {stg}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-900">
                        {item.cdrValue !== null ? item.cdrValue.toFixed(2) : '—'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/history/${item._id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            View Report
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(item)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Delete report"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3.5 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                icon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                icon={<ChevronRight className="h-3.5 w-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Delete Analysis Report"
        message="Are you sure you want to permanently delete this glaucoma screening report and its images?"
        confirmLabel="Delete Report"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
}

