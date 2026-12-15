import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Layers,
  Gauge,
  Activity,
  FolderHeart,
  Info,
  User,
  FileText,
} from 'lucide-react';
import { analysisService } from '../../services/analysisService';
import type { Patient, SavedAnalysis } from '../../types';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDateTime,
  formatStageLabel,
  getRiskTone,
  normalizeProbabilityPct,
  resolveMediaUrl,
} from '../../utils/formatters';

export function AnalysisReportPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [analysis, setAnalysis] = useState<SavedAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<'side-by-side' | 'overlay' | 'original'>('side-by-side');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    analysisService
      .getById(id)
      .then((res) => {
        if (active) setAnalysis(res);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Unable to load analysis report'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading screening report..." />;

  if (error || !analysis) {
    return (
      <Card>
        <CardBody className="py-12 text-center">
          <p className="text-sm text-rose-600">{error || 'Report not found'}</p>
          <Button variant="secondary" className="mt-4" onClick={() => navigate('/history')}>
            Back to History
          </Button>
        </CardBody>
      </Card>
    );
  }

  const patient =
    typeof analysis.patientId === 'object' ? (analysis.patientId as Patient) : null;
  const origUrl = resolveMediaUrl(analysis.originalImageUrl);
  const overlayUrl = resolveMediaUrl(analysis.segmentationOverlayUrl);

  const cls = formatClassificationLabel(analysis.classificationResult?.predictedClass);
  const stg = formatStageLabel(analysis.advancedClassificationResult?.predictedClass);
  const clsProbs = analysis.classificationResult?.probabilities || {};
  const advProbs = analysis.advancedClassificationResult?.probabilities || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        {patient && (
          <Link
            to={`/ehr/${patient._id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-100"
          >
            <FolderHeart className="h-4 w-4" />
            Open Patient EHR
          </Link>
        )}
      </div>

      {/* Patient & Report Header */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <User className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {patient?.patientName || 'Patient'}
              </h2>
              <p className="text-xs text-slate-500">
                {patient?.patientCode} · {patient ? `${patient.age} yrs · ${patient.gender}` : ''}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-medium text-slate-500">Examined on</p>
            <p className="text-sm font-semibold text-slate-900">
              {formatDateTime(analysis.analysisDate)}
            </p>
            <p className="text-xs text-slate-400">
              Screened by {analysis.doctorName} · {analysis.modelInfo}
            </p>
          </div>
        </CardBody>
      </Card>

      {/* Segmentation + CDR */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Retinal Image & Segmentation Overlay"
            subtitle="Optic disc and optic cup boundary visualization"
            icon={<Layers className="h-5 w-5" />}
            action={
              overlayUrl && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
                  {(
                    [
                      { id: 'side-by-side', label: 'Side by Side' },
                      { id: 'overlay', label: 'Overlay' },
                      { id: 'original', label: 'Original' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`rounded-lg px-2.5 py-1 ${
                        viewMode === m.id
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )
            }
          />
          <CardBody className="space-y-4">
            {viewMode === 'side-by-side' && overlayUrl ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <img
                    src={origUrl}
                    alt="Original retinal image"
                    className="h-64 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
                  />
                  <p className="mt-2 text-center text-xs text-slate-500">Original Image</p>
                </div>
                <div>
                  <img
                    src={overlayUrl}
                    alt="Segmentation overlay"
                    className="h-64 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
                  />
                  <p className="mt-2 text-center text-xs text-slate-500">Segmentation Overlay</p>
                </div>
              </div>
            ) : (
              <img
                src={viewMode === 'overlay' && overlayUrl ? overlayUrl : origUrl}
                alt="Retinal scan"
                className="h-72 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
              />
            )}

            <div className="flex items-center justify-center gap-6 rounded-xl bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-400" />
                Optic Disc
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />
                Optic Cup
              </span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Cup-to-Disc Ratio (CDR)"
            subtitle="Optic nerve head measurement"
            icon={<Gauge className="h-5 w-5" />}
          />
          <CardBody className="space-y-5">
            <div className="flex items-end justify-between">
              <p className="font-display text-4xl font-bold text-slate-900">
                {analysis.cdrValue !== null ? analysis.cdrValue.toFixed(2) : '—'}
              </p>
              {analysis.segmentationResult?.diagnosis && (
                <Badge
                  tone={
                    getRiskTone(analysis.segmentationResult.diagnosis) === 'healthy'
                      ? 'healthy'
                      : 'danger'
                  }
                >
                  {analysis.segmentationResult.diagnosis}
                </Badge>
              )}
            </div>

            {analysis.cdrValue !== null && (
              <div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-600"
                    style={{
                      width: `${Math.max(0, Math.min(100, analysis.cdrValue * 100))}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                  <span>0.0</span>
                  <span>0.5</span>
                  <span>1.0</span>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs leading-relaxed text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>
                CDR is one clinical indicator used in glaucoma assessment and should be
                interpreted alongside full ophthalmic evaluation.
              </p>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Classification & Advanced Staging */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Glaucoma Classification"
            subtitle="Binary screening result"
            icon={<Activity className="h-5 w-5" />}
          />
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-slate-50/80 p-4">
              <span className="text-sm font-medium text-slate-600">Result</span>
              <Badge
                tone={
                  getRiskTone(cls) === 'healthy'
                    ? 'healthy'
                    : getRiskTone(cls) === 'danger'
                      ? 'danger'
                      : 'neutral'
                }
                className="px-3 py-1 text-sm"
              >
                {cls}
              </Badge>
            </div>

            {Object.keys(clsProbs).length > 0 && (
              <div className="space-y-2.5">
                {Object.entries(clsProbs).map(([k, v]) => {
                  const pct = normalizeProbabilityPct(Number(v));
                  return (
                    <div key={k} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium">
                        <span>{formatClassificationLabel(k)}</span>
                        <span>{pct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Advanced Glaucoma Stage"
            subtitle="Normal / Early / Advanced severity staging"
            icon={<Activity className="h-5 w-5" />}
          />
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-slate-50/80 p-4">
              <div>
                <p className="text-xs text-slate-500">Stage</p>
                <p className="font-display text-xl font-bold text-slate-900">{stg}</p>
              </div>
              {typeof analysis.advancedClassificationResult?.confidence === 'number' && (
                <Badge tone="brand">
                  {analysis.advancedClassificationResult.confidence.toFixed(1)}% confidence
                </Badge>
              )}
            </div>

            {Object.keys(advProbs).length > 0 && (
              <div className="space-y-2.5">
                {Object.entries(advProbs).map(([k, v]) => {
                  const pct = normalizeProbabilityPct(Number(v));
                  return (
                    <div key={k} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium">
                        <span>{formatStageLabel(k)}</span>
                        <span>{pct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {analysis.notes && (
        <Card>
          <CardHeader
            title="Clinician Notes"
            icon={<FileText className="h-5 w-5" />}
          />
          <CardBody>
            <p className="whitespace-pre-line text-sm text-slate-700">{analysis.notes}</p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

