import { ShieldCheck, Mail, Calendar, Server, AlertTriangle } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Card, CardBody, CardHeader } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { formatDate } from '../../utils/formatters';
import { AI_API_URL } from '../../services/aiService';
import { API_BASE_URL } from '../../services/api';

export function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Clinician Profile"
          subtitle="Authenticated account details from Optim"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <CardBody className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Full Name</p>
            <p className="mt-1 text-base font-semibold text-slate-900">{user?.name}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Verification Status</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={user?.isEmailVerified ? 'healthy' : 'warning'}>
                {user?.isEmailVerified ? 'Email Verified' : 'Pending Verification'}
              </Badge>
              {user?.isDemo && (
                <Badge tone="warning">Shared Demo Account (Read-only security)</Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <Mail className="h-4 w-4 text-slate-400" />
            <span>{user?.email}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span>Member since {formatDate(user?.createdAt)}</span>
          </div>
        </CardBody>
      </Card>

      {user?.isDemo && (
        <Card>
          <CardBody className="flex items-start gap-3 rounded-2xl bg-amber-50/70">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">Shared Demo Account Security Restrictions</p>
              <p className="mt-1">
                You are signed into a shared demonstration workspace. Changing your email,
                changing or resetting the account password, and deleting this account are
                disabled on the server. Do not upload real patient data or personally
                identifiable medical records here.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Connected Services"
          subtitle="Configured application and AI inference endpoints"
          icon={<Server className="h-5 w-5" />}
        />
        <CardBody className="space-y-3 text-sm">
          <div className="flex flex-col justify-between gap-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
            <span className="font-medium text-slate-700">Application &amp; EHR API</span>
            <code className="text-xs text-blue-700">{API_BASE_URL}</code>
          </div>
          <div className="flex flex-col justify-between gap-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
            <span className="font-medium text-slate-700">Flask Glaucoma AI Server</span>
            <code className="text-xs text-teal-700">{AI_API_URL}</code>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex items-start gap-3 bg-amber-50/50 rounded-2xl">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Clinical Decision Support Notice</p>
            <p className="mt-1">
              Optim assists clinicians with automated optic disc/cup segmentation, Cup-to-Disc
              Ratio calculation, binary glaucoma classification, and severity staging. AI outputs
              and CDR values are clinical indicators only and should not replace comprehensive
              ophthalmological examination and professional diagnosis.
            </p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

