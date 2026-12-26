import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Upload,
  ScanEye,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Layers,
  Activity,
  Gauge,
  Save,
  Info,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import {
  overlayBase64ToDataUrl,
  runAdvancedClassification,
  runClassification,
  runSegmentation,
} from '../../services/aiService';
import {
  analysisService,
  VERCEL_SAFE_DIRECT_UPLOAD_THRESHOLD_BYTES,
} from '../../services/analysisService';
import type {
  AdvancedClassificationApiResponse,
  ClassificationApiResponse,
  SegmentationApiResponse,
} from '../../types';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { SaveToPatientModal } from './SaveToPatientModal';
import { useToast } from '../../components/Toast';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatStageLabel,
  getRiskTone,
  normalizeProbabilityPct,
} from '../../utils/formatters';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const STAGES: Array<{ key: string; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'early_glucoma', label: 'Early' },
  { key: 'advanced_glucoma', label: 'Advanced' },
];

export function GlaucomaAnalysisPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId');
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [validationError, setValidationError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [segLoading, setSegLoading] = useState(false);
  const [clsLoading, setClsLoading] = useState(false);
  const [advLoading, setAdvLoading] = useState(false);

  const [segData, setSegData] = useState<SegmentationApiResponse | null>(null);
  const [clsData, setClsData] = useState<ClassificationApiResponse | null>(null);
  const [advData, setAdvData] = useState<AdvancedClassificationApiResponse | null>(null);

  const [segError, setSegError] = useState('');
  const [clsError, setClsError] = useState('');
  const [advError, setAdvError] = useState('');

  const [imageViewMode, setImageViewMode] = useState<'side-by-side' | 'overlay' | 'original'>(
    'side-by-side'
  );
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isAnyLoading = segLoading || clsLoading || advLoading;
  const hasAnyResult = Boolean(segData || clsData || advData);

  const handleFileSelect = (file: File | undefined | null) => {
    if (!file) return;
    setValidationError('');

    if (!ALLOWED_TYPES.has(file.type)) {
      setValidationError('Unsupported image format. Please select a JPG, PNG, or WEBP fundus image.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setValidationError('Image file size must be 15MB or smaller.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setSegData(null);
    setClsData(null);
    setAdvData(null);
    setSegError('');
    setClsError('');
    setAdvError('');
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(e.target.files?.[0]);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files?.[0]);
  };

  const executeSegmentation = async (file: File) => {
    setSegLoading(true);
    setSegError('');
    try {
      const res = await runSegmentation(file);
      setSegData(res);
    } catch (err) {
      setSegError(extractErrorMessage(err, 'Segmentation endpoint (/segment) failed.'));
    } finally {
      setSegLoading(false);
    }
  };

  const executeClassification = async (file: File) => {
    setClsLoading(true);
    setClsError('');
    try {
      const res = await runClassification(file);
      setClsData(res);
    } catch (err) {
      setClsError(extractErrorMessage(err, 'Classification endpoint (/classify) failed.'));
    } finally {
      setClsLoading(false);
    }
  };

  const executeAdvanced = async (file: File) => {
    setAdvLoading(true);
    setAdvError('');
    try {
      const res = await runAdvancedClassification(file);
      setAdvData(res);
    } catch (err) {
      setAdvError(
        extractErrorMessage(err, 'Advanced staging endpoint (/classify_advanced) failed.')
      );
    } finally {
      setAdvLoading(false);
    }
  };

  // Matches Flutter's parallel Future.wait across all 3 Flask endpoints, while using
  // Promise.allSettled so partial failures never discard successful model outputs.
  const handleAnalyzeAll = async () => {
    if (!selectedFile) {
      setValidationError('Please upload a retinal fundus image first.');
      return;
    }

    await Promise.allSettled([
      executeSegmentation(selectedFile),
      executeClassification(selectedFile),
      executeAdvanced(selectedFile),
    ]);
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setValidationError('');
    setSegData(null);
    setClsData(null);
    setAdvData(null);
    setSegError('');
    setClsError('');
    setAdvError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSaveReport = async (patientId: string, notes: string) => {
    if (!selectedFile) return;
    setIsSaving(true);
    try {
      const formData = new FormData();
      if (selectedFile.size > VERCEL_SAFE_DIRECT_UPLOAD_THRESHOLD_BYTES) {
        const sig = await analysisService.getUploadSignature('original');
        const uploadedOriginal = await analysisService.uploadDirectToCloudinary(
          selectedFile,
          sig
        );
        formData.append('uploadReceiptToken', sig.uploadReceiptToken);
        formData.append(
          'preuploadedOriginalAsset',
          JSON.stringify(uploadedOriginal)
        );
      } else {
        formData.append('image', selectedFile, selectedFile.name || 'fundus.jpg');
      }
      formData.append('patientId', patientId);
      formData.append('notes', notes);

      if (segData) {
        formData.append('segmentationOverlayBase64', segData.segmentation_overlay || '');
        formData.append(
          'cdrValue',
          typeof segData.cdr === 'number' ? String(segData.cdr) : ''
        );
        formData.append(
          'segmentationResult',
          JSON.stringify({
            cdr: segData.cdr ?? null,
            diagnosis: segData.diagnosis ?? '',
            available: true,
          })
        );
      }

      if (clsData) {
        formData.append(
          'classificationResult',
          JSON.stringify({
            predictedClass: clsData.predicted_class || '',
            probabilities: clsData.probabilities || {},
            available: true,
          })
        );
      }

      if (advData) {
        formData.append(
          'advancedClassificationResult',
          JSON.stringify({
            predictedClass: advData.predicted_class || '',
            confidence: typeof advData.confidence === 'number' ? advData.confidence : null,
            probabilities: advData.probabilities || {},
            available: true,
          })
        );
      }

      const saved = await analysisService.saveAnalysis(formData);
      showToast('Glaucoma analysis saved to patient EHR');
      setSaveModalOpen(false);
      navigate(`/history/${saved._id}`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save analysis report'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const overlayUrl = segData?.segmentation_overlay
    ? overlayBase64ToDataUrl(segData.segmentation_overlay)
    : '';
  const prettyClassification = clsData ? formatClassificationLabel(clsData.predicted_class) : '';
  const prettyStage = advData ? formatStageLabel(advData.predicted_class) : '';

  return (
    <div className="space-y-6">
      {/* Header & Upload Section */}
      <Card>
        <CardHeader
          title="Retinal Fundus Image Screening"
          subtitle="Upload a retinal fundus image to run segmentation (/segment), binary classification (/classify), and advanced staging (/classify_advanced) in parallel"
          icon={<ScanEye className="h-5 w-5" />}
          action={
            selectedFile && (
              <Button
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleReset}
                disabled={isAnyLoading}
              >
                New Analysis
              </Button>
            )
          }
        />
        <CardBody className="space-y-5">
          {validationError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            onClick={() => !isAnyLoading && fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/60'
                : 'border-slate-200 bg-slate-50/50 hover:border-blue-400 hover:bg-blue-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onInputChange}
              className="hidden"
              data-testid="fundus-file-input"
            />

            {previewUrl ? (
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:text-left">
                <img
                  src={previewUrl}
                  alt="Selected retinal fundus preview"
                  className="h-44 w-44 rounded-xl border border-slate-200 bg-slate-900 object-cover shadow-sm"
                />
                <div className="space-y-2">
                  <Badge tone="brand">Ready for Screening</Badge>
                  <p className="text-sm font-semibold text-slate-900">{selectedFile?.name}</p>
                  <p className="text-xs text-slate-500">
                    {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : ''} · Click
                    or drop a different image to replace
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center py-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Click to upload or drag &amp; drop a retinal fundus image
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supports JPG, PNG, and WEBP up to 15MB
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              All three AI models execute concurrently against the configured Flask AI server.
            </p>
            <div className="flex items-center gap-3">
              {hasAnyResult && (
                <Button
                  variant="teal"
                  icon={<Save className="h-4 w-4" />}
                  onClick={() => setSaveModalOpen(true)}
                  disabled={isAnyLoading}
                >
                  Save Report to Patient
                </Button>
              )}
              <Button
                onClick={handleAnalyzeAll}
                disabled={!selectedFile || isAnyLoading}
                isLoading={isAnyLoading}
                icon={<ScanEye className="h-4 w-4" />}
              >
                {isAnyLoading ? 'Analyzing Retinal Image...' : 'Run Glaucoma Analysis'}
              </Button>
            </div>
          </div>

          {isAnyLoading && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4 sm:grid-cols-3">
              {[
                { label: 'Optic Disc & Cup Segmentation', active: segLoading, done: Boolean(segData) },
                { label: 'Glaucoma Classification', active: clsLoading, done: Boolean(clsData) },
                { label: 'Advanced Glaucoma Staging', active: advLoading, done: Boolean(advData) },
              ].map((step) => (
                <div key={step.label} className="flex items-center gap-2 text-xs font-medium">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        step.active ? 'animate-pulse bg-blue-600' : 'bg-slate-300'
                      }`}
                    />
                  )}
                  <span className={step.done ? 'text-emerald-800' : 'text-slate-700'}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Partial / Individual Error Retry Banners */}
      {(segError || clsError || advError) && (
        <div className="space-y-2.5">
          {segError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Segmentation Error:</strong> {segError}
                </span>
              </div>
              {selectedFile && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => executeSegmentation(selectedFile)}
                  isLoading={segLoading}
                >
                  Retry Segmentation
                </Button>
              )}
            </div>
          )}
          {clsError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Classification Error:</strong> {clsError}
                </span>
              </div>
              {selectedFile && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => executeClassification(selectedFile)}
                  isLoading={clsLoading}
                >
                  Retry Classification
                </Button>
              )}
            </div>
          )}
          {advError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Advanced Staging Error:</strong> {advError}
                </span>
              </div>
              {selectedFile && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => executeAdvanced(selectedFile)}
                  isLoading={advLoading}
                >
                  Retry Advanced Staging
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Results Display */}
      {hasAnyResult && (
        <div className="space-y-6">
          {/* A. Segmentation + D. CDR */}
          {segData && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader
                  title="Optic Disc & Optic Cup Segmentation"
                  subtitle="Visual boundary overlay returned by /segment"
                  icon={<Layers className="h-5 w-5" />}
                  action={
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
                      {(
                        [
                          { id: 'side-by-side', label: 'Side by Side' },
                          { id: 'overlay', label: 'Overlay' },
                          { id: 'original', label: 'Original' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setImageViewMode(mode.id)}
                          className={`rounded-lg px-2.5 py-1 transition-colors ${
                            imageViewMode === mode.id
                              ? 'bg-white text-blue-700 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  }
                />
                <CardBody className="space-y-4">
                  {imageViewMode === 'side-by-side' ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <img
                          src={previewUrl}
                          alt="Original retinal fundus"
                          className="h-64 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
                        />
                        <p className="mt-2 text-center text-xs font-medium text-slate-500">
                          Original Retinal Image
                        </p>
                      </div>
                      <div>
                        {overlayUrl ? (
                          <img
                            src={overlayUrl}
                            alt="Optic disc and cup segmentation overlay"
                            className="h-64 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
                          />
                        ) : (
                          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                            No overlay returned
                          </div>
                        )}
                        <p className="mt-2 text-center text-xs font-medium text-slate-500">
                          Segmentation Overlay
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <img
                        src={imageViewMode === 'overlay' && overlayUrl ? overlayUrl : previewUrl}
                        alt={
                          imageViewMode === 'overlay'
                            ? 'Segmentation overlay'
                            : 'Original retinal fundus'
                        }
                        className="h-72 w-full rounded-xl border border-slate-200 bg-slate-950 object-contain"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-6 rounded-xl bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-amber-400 ring-1 ring-amber-500/40" />
                      Optic Disc Segmentation
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-emerald-500 ring-1 ring-emerald-600/40" />
                      Optic Cup Segmentation
                    </span>
                  </div>
                </CardBody>
              </Card>

              {/* D. Cup-to-Disc Ratio (CDR) */}
              <Card>
                <CardHeader
                  title="Cup-to-Disc Ratio (CDR)"
                  subtitle="Structural optic nerve head ratio"
                  icon={<Gauge className="h-5 w-5" />}
                />
                <CardBody className="space-y-5">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Measured CDR</p>
                      <p className="mt-1 font-display text-4xl font-bold text-slate-900">
                        {typeof segData.cdr === 'number' ? segData.cdr.toFixed(2) : '—'}
                      </p>
                    </div>
                    {segData.diagnosis && (
                      <Badge
                        tone={
                          getRiskTone(segData.diagnosis) === 'healthy'
                            ? 'healthy'
                            : getRiskTone(segData.diagnosis) === 'danger'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {segData.diagnosis}
                      </Badge>
                    )}
                  </div>

                  {typeof segData.cdr === 'number' && (
                    <div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-600 transition-all"
                          style={{
                            width: `${Math.max(0, Math.min(100, segData.cdr * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[11px] font-medium text-slate-400">
                        <span>0.0</span>
                        <span>0.5</span>
                        <span>1.0</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs leading-relaxed text-slate-700">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <p>
                      The Cup-to-Disc Ratio (CDR) is one clinical indicator used in glaucoma
                      assessment. It should be evaluated alongside intraocular pressure (IOP),
                      visual field testing, OCT RNFL thickness, and clinical examination rather
                      than used alone for diagnosis.
                    </p>
                  </div>
                </CardBody>
              </Card>
            </div>
          )}

          {/* B. Binary Classification & C. Advanced Staging */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {clsData && (
              <Card>
                <CardHeader
                  title="Glaucoma Classification"
                  subtitle="Binary screening output from /classify"
                  icon={<Activity className="h-5 w-5" />}
                />
                <CardBody className="space-y-5">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Classification Result</p>
                      <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                        {prettyClassification}
                      </p>
                    </div>
                    <Badge
                      tone={
                        getRiskTone(prettyClassification) === 'healthy'
                          ? 'healthy'
                          : getRiskTone(prettyClassification) === 'danger'
                            ? 'danger'
                            : 'neutral'
                      }
                      className="px-3.5 py-1 text-sm"
                    >
                      {clsData.predicted_class}
                    </Badge>
                  </div>

                  {clsData.probabilities && Object.keys(clsData.probabilities).length > 0 && (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        API Class Probabilities
                      </p>
                      {Object.entries(clsData.probabilities).map(([rawKey, rawVal]) => {
                        const pct = normalizeProbabilityPct(Number(rawVal));
                        const label = formatClassificationLabel(rawKey);
                        const isGlaucoma = label === 'Glaucoma';
                        return (
                          <div key={rawKey} className="space-y-1">
                            <div className="flex justify-between text-xs font-medium">
                              <span className="text-slate-700">{label}</span>
                              <span className="font-semibold text-slate-900">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  isGlaucoma ? 'bg-rose-500' : 'bg-emerald-500'
                                }`}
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
            )}

            {advData && (
              <Card>
                <CardHeader
                  title="Advanced Glaucoma Stage Classification"
                  subtitle="Severity staging output from /classify_advanced"
                  icon={<ImageIcon className="h-5 w-5" />}
                />
                <CardBody className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Predicted Stage</p>
                      <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                        {prettyStage}
                      </p>
                    </div>
                    {typeof advData.confidence === 'number' && (
                      <Badge tone="brand" className="px-3 py-1 text-xs">
                        {advData.confidence.toFixed(1)}% confidence
                      </Badge>
                    )}
                  </div>

                  {/* Three Stage Indicator */}
                  <div className="grid grid-cols-3 gap-2">
                    {STAGES.map((stage) => {
                      const active =
                        prettyStage.toLowerCase() === stage.label.toLowerCase();
                      const activeTone =
                        stage.label === 'Normal'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : stage.label === 'Early'
                            ? 'border-amber-500 bg-amber-50 text-amber-800'
                            : 'border-rose-500 bg-rose-50 text-rose-800';
                      return (
                        <div
                          key={stage.key}
                          className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${
                            active
                              ? activeTone
                              : 'border-slate-200 bg-white text-slate-400'
                          }`}
                        >
                          {stage.label}
                        </div>
                      );
                    })}
                  </div>

                  {advData.probabilities && Object.keys(advData.probabilities).length > 0 && (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Stage Probabilities
                      </p>
                      {Object.entries(advData.probabilities).map(([rawKey, rawVal]) => {
                        const pct = normalizeProbabilityPct(Number(rawVal));
                        const stageLabel = formatStageLabel(rawKey);
                        return (
                          <div key={rawKey} className="space-y-1">
                            <div className="flex justify-between text-xs font-medium">
                              <span className="text-slate-700">{stageLabel}</span>
                              <span className="font-semibold text-slate-900">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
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
            )}
          </div>
        </div>
      )}

      <SaveToPatientModal
        open={saveModalOpen}
        preselectedPatientId={preselectedPatientId}
        isSaving={isSaving}
        onClose={() => setSaveModalOpen(false)}
        onSave={handleSaveReport}
      />
    </div>
  );
}
