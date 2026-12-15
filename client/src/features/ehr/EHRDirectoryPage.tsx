import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, FolderHeart, ChevronRight, Users, UserPlus } from 'lucide-react';
import { patientService } from '../../services/patientService';
import type { Patient } from '../../types';
import { Card, CardBody } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDate,
  formatStageLabel,
  getRiskTone,
} from '../../utils/formatters';

export function EHRDirectoryPage() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const list = await patientService.list(search, 'lastExam');
        if (active) setPatients(list);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Could not load EHR records'));
      } finally {
        if (active) setLoading(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Electronic Health Records (EHR)
          </h2>
          <p className="text-sm text-slate-500">
            Select a patient to view longitudinal retinal imaging, CDR trends, and diagnostic
            reports
          </p>
        </div>
        <Button
          variant="teal"
          icon={<UserPlus className="h-4 w-4" />}
          onClick={() => navigate('/patients')}
        >
          Manage Patients
        </Button>
      </div>

      <Card>
        <CardBody className="p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient EHR by name, patient code, or phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </CardBody>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading patient EHR records..." />
      ) : error ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-rose-600">{error}</CardBody>
        </Card>
      ) : patients.length === 0 ? (
        <EmptyState
          icon={<FolderHeart className="h-6 w-6" />}
          title={search ? 'No matching patient EHRs' : 'No patient records yet'}
          description="Patients appear here once added or when you save a glaucoma analysis for them."
          action={
            <Button size="sm" onClick={() => navigate('/analysis')}>
              Start Glaucoma Analysis
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {patients.map((p) => {
            const cls = formatClassificationLabel(p.latestClassification);
            const stage = formatStageLabel(p.latestStage);
            return (
              <Link
                key={p._id}
                to={`/ehr/${p._id}`}
                className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition-all hover:border-blue-300 hover:shadow-elevated"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-display text-base font-bold text-blue-700">
                      {p.patientName.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 group-hover:text-blue-700">
                        {p.patientName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {p.patientCode} · {p.age} yrs · {p.gender}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-blue-600" />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                  <Badge tone="neutral">
                    <Users className="h-3 w-3" />
                    {p.analysisCount || 0} {p.analysisCount === 1 ? 'exam' : 'exams'}
                  </Badge>
                  {p.latestCdr !== null && p.latestCdr !== undefined && (
                    <Badge tone="brand">CDR {p.latestCdr.toFixed(2)}</Badge>
                  )}
                  {p.latestClassification && (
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
                  )}
                  {p.latestStage && (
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
                      {stage}
                    </Badge>
                  )}
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  Last Exam: {p.lastExamAt ? formatDate(p.lastExamAt) : 'Not examined yet'}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

