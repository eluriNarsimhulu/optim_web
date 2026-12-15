import type { ReactNode } from 'react';
import { ShieldCheck, Activity, FileText } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left clinical showcase panel */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-gradient-to-br from-slate-900 via-blue-950 to-teal-950 p-12 text-white">
        <BrandLogo light />

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 ring-1 ring-white/15">
            <Activity className="h-3.5 w-3.5" />
            AI Ophthalmology Workspace
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            Precision Glaucoma Screening &amp; Longitudinal CDR Tracking
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Upload retinal fundus images to run optic disc &amp; cup segmentation, binary
            glaucoma classification, and advanced staging—integrated directly with patient
            Electronic Health Records.
          </p>

          <div className="space-y-3 pt-4">
            <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3.5 ring-1 ring-white/10">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
              <div>
                <p className="text-sm font-semibold text-white">Verified Clinician Access</p>
                <p className="text-xs text-slate-300">
                  Doctor-scoped patient records and encrypted session security.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3.5 ring-1 ring-white/10">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
              <div>
                <p className="text-sm font-semibold text-white">Integrated EHR &amp; CDR Trends</p>
                <p className="text-xs text-slate-300">
                  Track Cup-to-Disc Ratio progression across patient visits.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Optim is a clinical decision support tool and does not replace professional medical
          diagnosis.
        </p>
      </div>

      {/* Right form panel */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900">{title}</h2>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-card">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

