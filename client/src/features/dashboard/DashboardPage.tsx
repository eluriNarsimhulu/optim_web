import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  Activity,
  AlertTriangle,
  CheckCircle2,
  ScanEye,
  ArrowRight,
  TrendingUp,
  UserPlus,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { dashboardService } from '../../services/dashboardService';
import type { DashboardStatsResponse, Patient } from '../../types';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDate,
  formatStageLabel,
  getRiskTone,
} from '../../utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardService.getStats();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load dashboard metrics'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading) {
    return <LoadingSpinner label="Loading clinical dashboard..." />;
  }

  if (error) {
    return (
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm font-medium text-rose-600">{error}</p>
          <Button variant="secondary" onClick={loadStats}>
            Retry
          </Button>
        </CardBody>
      </Card>
    );
  }

  const stats = data?.stats || {
    totalPatients: 0,
    totalAnalyses: 0,
    glaucomaCases: 0,
    healthyCases: 0,
  };

  const chartData = (data?.cdrTrend || []).map((point) => ({
    label: formatDate(point.date),
    cdr: Number(point.cdr.toFixed(2)),
    patient: point.patientName,
  }));

  const kpis = [
    {
      label: 'Total Patients',
      value: stats.totalPatients,
      icon: Users,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Total Analyses',
      value: stats.totalAnalyses,
      icon: Activity,
      tone: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Glaucoma Cases Detected',
      value: stats.glaucomaCases,
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Healthy Cases',
      value: stats.healthyCases,
      icon: CheckCircle2,
      tone: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Action Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-blue-200/70 bg-gradient-to-r from-blue-600 to-teal-600 p-6 text-white shadow-card sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-xs font-medium text-white">
            AI Retinal Screening
          </span>
          <h2 className="mt-2 font-display text-xl font-bold">
            Start a New Glaucoma Screening
          </h2>
          <p className="mt-1 text-sm text-blue-50">
            Upload a retinal fundus image for optic disc/cup segmentation, CDR calculation,
            classification, and staging.
          </p>
        </div>
        <Button
          onClick={() => navigate('/analysis')}
          className="shrink-0 bg-white text-blue-700 hover:bg-blue-50"
          size="lg"
          icon={<ScanEye className="h-5 w-5" />}
        >
          New Glaucoma Analysis
        </Button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardBody className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                  <p className="mt-1.5 font-display text-3xl font-bold text-slate-900">
                    {kpi.value}
                  </p>
                </div>
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl ${kpi.tone}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* CDR Trend Chart & Recent Patient Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="CDR Trend Across Recent Screenings"
            subtitle="Cup-to-Disc Ratio values recorded from saved analyses"
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <CardBody>
            {chartData.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-6 w-6" />}
                title="No CDR trend data yet"
                description="Complete and save a glaucoma screening to visualize Cup-to-Disc Ratio trends across visits."
                action={
                  <Button size="sm" onClick={() => navigate('/analysis')}>
                    Run First Analysis
                  </Button>
                }
              />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cdrFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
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
                    <Area
                      type="monotone"
                      dataKey="cdr"
                      name="CDR"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#cdrFill)"
                      dot={{ r: 4, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Recent Patient Activity"
            subtitle="Latest registered or examined patients"
            icon={<Users className="h-5 w-5" />}
            action={
              <Link
                to="/patients"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View all
              </Link>
            }
          />
          <CardBody>
            {!data?.recentPatients.length ? (
              <EmptyState
                icon={<UserPlus className="h-6 w-6" />}
                title="No patients registered"
                description="Add a patient record or save your first glaucoma screening."
                action={
                  <Button size="sm" variant="secondary" onClick={() => navigate('/patients')}>
                    Add Patient
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {data.recentPatients.map((patient) => (
                  <Link
                    key={patient._id}
                    to={`/ehr/${patient._id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/30"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {patient.patientName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {patient.patientCode} · {patient.age} yrs · {patient.gender}
                      </p>
                    </div>
                    <div className="ml-3 text-right shrink-0">
                      <p className="text-[11px] font-medium text-slate-400">
                        {patient.lastExamAt ? 'Last exam' : 'Added'}
                      </p>
                      <p className="text-xs font-medium text-slate-600">
                        {formatDate(patient.lastExamAt || patient.createdAt)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Recent Analyses Table */}
      <Card>
        <CardHeader
          title="Recent Analyses"
          subtitle="Latest saved retinal screenings across your patients"
          icon={<Clock className="h-5 w-5" />}
          action={
            <Link
              to="/history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Full history <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        <CardBody>
          {!data?.recentAnalyses.length ? (
            <EmptyState
              icon={<ScanEye className="h-6 w-6" />}
              title="No analyses recorded yet"
              description="Run a retinal fundus screening and assign it to a patient to see recent analyses here."
              action={
                <Button size="sm" onClick={() => navigate('/analysis')}>
                  Start Analysis
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3 pr-4">Patient</th>
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4">Classification</th>
                    <th className="pb-3 pr-4">Advanced Stage</th>
                    <th className="pb-3 pr-4">CDR</th>
                    <th className="pb-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentAnalyses.map((item) => {
                    const patient =
                      typeof item.patientId === 'object' ? (item.patientId as Patient) : null;
                    const cls = formatClassificationLabel(
                      item.classificationResult?.predictedClass
                    );
                    const stage = formatStageLabel(
                      item.advancedClassificationResult?.predictedClass
                    );
                    return (
                      <tr key={item._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-slate-900">
                            {patient?.patientName || 'Patient'}
                          </p>
                          <p className="text-xs text-slate-500">{patient?.patientCode || ''}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600">
                          {formatDate(item.analysisDate)}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={getRiskTone(cls) === 'healthy' ? 'healthy' : getRiskTone(cls) === 'danger' ? 'danger' : 'neutral'}>
                            {cls}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4">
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
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-slate-800">
                          {item.cdrValue !== null ? item.cdrValue.toFixed(2) : '—'}
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            to={`/history/${item._id}`}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            View report
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

