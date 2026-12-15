import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Phone,
  MapPin,
  Mail,
  FileText,
  ScanEye,
  TrendingUp,
  Edit2,
  GitCompare,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { patientService, type PatientPayload } from '../../services/patientService';
import type { Patient, SavedAnalysis } from '../../types';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { PatientFormModal } from '../patients/PatientFormModal';
import { useToast } from '../../components/Toast';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDate,
  formatDateTime,
  formatStageLabel,
  getRiskTone,
  resolveMediaUrl,
} from '../../utils/formatters';

export function PatientEHRPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [analyses, setAnalyses] = useState<SavedAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  // Date comparison state
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  const loadEHR = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    setError('');
    try {
      const res = await patientService.getAnalyses(patientId);
      setPatient(res.patient);
      setAnalyses(res.analyses);
      if (res.analyses.length >= 2) {
        setCompareA(res.analyses[1]._id);
        setCompareB(res.analyses[0]._id);
      } else if (res.analyses.length === 1) {
        setCompareA(res.analyses[0]._id);
        setCompareB(res.analyses[0]._id);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load patient EHR'));
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadEHR();
  }, [loadEHR]);

  const handleUpdatePatient = async (payload: PatientPayload) => {
    if (!patient) return;
    const updated = await patientService.update(patient._id, payload);
    setPatient(updated);
    showToast('Patient EHR updated');
  };

  const chartData = useMemo(() => {
    return [...analyses]
      .reverse()
      .filter((a) => a.cdrValue !== null && a.cdrValue !== undefined)
      .map((a) => ({
        dateLabel: formatDate(a.analysisDate),
        cdr: Number((a.cdrValue as number).toFixed(2)),
        classification: formatClassificationLabel(a.classificationResult?.predictedClass),
      }));
  }, [analyses]);

  const analysisA = analyses.find((a) => a._id === compareA) || null;
  const analysisB = analyses.find((a) => a._id === compareB) || null;
  const cdrDelta =
    analysisA?.cdrValue !== null &&
    analysisA?.cdrValue !== undefined &&
    analysisB?.cdrValue !== null &&
    analysisB?.cdrValue !== undefined
      ? analysisB.cdrValue - analysisA.cdrValue
      : null;

  if (loading) return <LoadingSpinner label="Loading patient EHR..." />;

  if (error || !patient) {
    return (
      <Card>
        <CardBody className="py-12 text-center">
          <p className="text-sm text-rose-600">{error || 'Patient not found'}</p>
          <Button variant="secondary" className="mt-4" onClick={() => navigate('/ehr')}>
            Back to EHR Directory
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/ehr')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to EHR Directory
        </button>
        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            icon={<Edit2 className="h-4 w-4" />}
            onClick={() => setEditOpen(true)}
          >
            Edit Patient
          </Button>
          <Button
            icon={<ScanEye className="h-4 w-4" />}
            onClick={() => navigate(`/analysis?patientId=${patient._id}`)}
          >
            New Screening for Patient
          </Button>
        </div>
      </div>

      {/* Patient Personal & Medical Details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={patient.patientName}
            subtitle={`Patient ID: ${patient.patientCode} · Registered ${formatDate(patient.createdAt)}`}
            icon={<User className="h-5 w-5" />}
          />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50/80 p-3.5">
              <p className="text-xs font-medium text-slate-500">Demographics</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {patient.age} years · {patient.gender}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50/80 p-3.5">
              <p className="text-xs font-medium text-slate-500">Total Screenings</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {analyses.length} {analyses.length === 1 ? 'analysis' : 'analyses'}
              </p>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-700">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>{patient.contactInformation?.phone || 'No phone on file'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-700">
              <Mail className="h-4 w-4 text-slate-400" />
              <span>{patient.contactInformation?.email || 'No email on file'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-700 sm:col-span-2">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{patient.contactInformation?.address || 'No address on file'}</span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Medical History"
            subtitle="Clinical background & notes"
            icon={<FileText className="h-5 w-5" />}
          />
          <CardBody>
            {patient.medicalHistory ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {patient.medicalHistory}
              </p>
            ) : (
              <p className="text-sm italic text-slate-400">
                No medical history recorded yet. Click &ldquo;Edit Patient&rdquo; to add notes.
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      {/* CDR Trend Chart */}
      <Card>
        <CardHeader
          title="Longitudinal CDR Trend"
          subtitle="Cup-to-Disc Ratio progression across examination dates (CDR is one clinical indicator used alongside full examination)"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <CardBody>
          {chartData.length < 1 ? (
            <EmptyState
              icon={<TrendingUp className="h-6 w-6" />}
              title="No CDR measurements recorded"
              description="Save at least one glaucoma screening with segmentation for this patient to view their CDR trend."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="dateLabel" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis
                    domain={[0, 1]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickFormatter={(v) => Number(v).toFixed(1)}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cdr"
                    name="CDR"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 7 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Compare CDR Values Across Dates */}
      {analyses.length >= 2 && (
        <Card>
          <CardHeader
            title="Compare CDR Across Analysis Dates"
            subtitle="Side-by-side comparison of retinal imaging, CDR, classification, and staging"
            icon={<GitCompare className="h-5 w-5" />}
          />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Baseline Visit (Date A)
                </label>
                <select
                  value={compareA}
                  onChange={(e) => setCompareA(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {formatDateTime(a.analysisDate)} — CDR{' '}
                      {a.cdrValue !== null ? a.cdrValue.toFixed(2) : 'N/A'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Follow-up Visit (Date B)
                </label>
                <select
                  value={compareB}
                  onChange={(e) => setCompareB(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {formatDateTime(a.analysisDate)} — CDR{' '}
                      {a.cdrValue !== null ? a.cdrValue.toFixed(2) : 'N/A'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {analysisA && analysisB && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  { label: 'Visit A', item: analysisA },
                  { label: 'Visit B', item: analysisB },
                ].map(({ label, item }) => (
                  <div
                    key={label}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {label} · {formatDate(item.analysisDate)}
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold text-slate-900">
                      CDR {item.cdrValue !== null ? item.cdrValue.toFixed(2) : '—'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge
                        tone={
                          getRiskTone(
                            formatClassificationLabel(item.classificationResult?.predictedClass)
                          ) === 'healthy'
                            ? 'healthy'
                            : 'danger'
                        }
                      >
                        {formatClassificationLabel(item.classificationResult?.predictedClass)}
                      </Badge>
                      <Badge tone="neutral">
                        {formatStageLabel(item.advancedClassificationResult?.predictedClass)}
                      </Badge>
                    </div>
                  </div>
                ))}

                <div className="flex flex-col justify-center rounded-xl border border-blue-200/70 bg-blue-50/50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    CDR Change (B − A)
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold text-slate-900">
                    {cdrDelta !== null
                      ? `${cdrDelta >= 0 ? '+' : ''}${cdrDelta.toFixed(2)}`
                      : '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Clinical correlation with IOP and visual fields is recommended.
                  </p>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Chronological Analysis History */}
      <Card>
        <CardHeader
          title="Examination & Analysis History"
          subtitle="Original fundus scans, segmentation overlays, classification, and staging records"
          icon={<Calendar className="h-5 w-5" />}
        />
        <CardBody>
          {analyses.length === 0 ? (
            <EmptyState
              icon={<ScanEye className="h-6 w-6" />}
              title="No glaucoma analyses saved for this patient"
              description="Run a new glaucoma analysis and save it to this patient's EHR."
              action={
                <Button
                  size="sm"
                  onClick={() => navigate(`/analysis?patientId=${patient._id}`)}
                >
                  Screen Retinal Image
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {analyses.map((a) => {
                const cls = formatClassificationLabel(a.classificationResult?.predictedClass);
                const stage = formatStageLabel(a.advancedClassificationResult?.predictedClass);
                return (
                  <div
                    key={a._id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 p-4 transition-colors hover:border-blue-200 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2 shrink-0">
                        <img
                          src={resolveMediaUrl(a.originalImageUrl)}
                          alt="Original retinal fundus"
                          className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                        />
                        {a.segmentationOverlayUrl && (
                          <img
                            src={resolveMediaUrl(a.segmentationOverlayUrl)}
                            alt="Segmentation overlay"
                            className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                          />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {formatDateTime(a.analysisDate)}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <Badge tone="brand">
                            CDR {a.cdrValue !== null ? a.cdrValue.toFixed(2) : '—'}
                          </Badge>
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
                          <Badge
                            tone={
                              getRiskTone(stage) === 'healthy'
                                ? 'healthy'
                                : getRiskTone(stage) === 'warning'
                                  ? 'warning'
                                  : getRiskTone(stage) === 'danger'
                                    ? 'danger'
                                    : 'neutral'
                            }
                          >
                            Stage: {stage}
                          </Badge>
                        </div>
                        {a.segmentationResult?.diagnosis && (
                          <p className="mt-1 text-xs text-slate-500">
                            Segmentation indicator: {a.segmentationResult.diagnosis}
                          </p>
                        )}
                      </div>
                    </div>

                    <Link
                      to={`/history/${a._id}`}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open Report
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <PatientFormModal
        open={editOpen}
        initialPatient={patient}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdatePatient}
      />
    </div>
  );
}

