import { useEffect, useState } from 'react';
import { Search, UserPlus, Check, Save, X } from 'lucide-react';
import { patientService, type PatientPayload } from '../../services/patientService';
import type { Patient } from '../../types';
import { Button } from '../../components/Button';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { PatientFormModal } from '../patients/PatientFormModal';
import { extractErrorMessage } from '../../utils/formatters';

interface SaveToPatientModalProps {
  open: boolean;
  preselectedPatientId?: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (patientId: string, notes: string) => Promise<void>;
}

export function SaveToPatientModal({
  open,
  preselectedPatientId,
  isSaving,
  onClose,
  onSave,
}: SaveToPatientModalProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(preselectedPatientId || '');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addPatientOpen, setAddPatientOpen] = useState(false);

  const fetchPatients = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await patientService.list(search, 'lastExam');
      setPatients(list);
      if (preselectedPatientId && list.some((p) => p._id === preselectedPatientId)) {
        setSelectedId(preselectedPatientId);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load patients'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(fetchPatients, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, search]);

  if (!open) return null;

  const handleCreatePatient = async (payload: PatientPayload) => {
    const created = await patientService.create(payload);
    setPatients((prev) => [created, ...prev]);
    setSelectedId(created._id);
  };

  const handleConfirmSave = async () => {
    if (!selectedId) return;
    await onSave(selectedId, notes);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
        <div
          role="dialog"
          aria-modal="true"
          className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-elevated"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Save Analysis to Patient EHR
              </h3>
              <p className="text-xs text-slate-500">
                Select an existing patient or register a new one
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, code (P-00001), or phone..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <Button
                type="button"
                variant="teal"
                size="sm"
                icon={<UserPlus className="h-4 w-4" />}
                onClick={() => setAddPatientOpen(true)}
              >
                New Patient
              </Button>
            </div>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/50 p-2">
              {loading ? (
                <LoadingSpinner label="Loading patients..." />
              ) : patients.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No patients found. Click &ldquo;New Patient&rdquo; to create one.
                </div>
              ) : (
                patients.map((p) => {
                  const isSelected = selectedId === p._id;
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => setSelectedId(p._id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/70'
                          : 'border-transparent bg-white hover:border-slate-200'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{p.patientName}</p>
                        <p className="text-xs text-slate-500">
                          {p.patientCode} · {p.age} yrs · {p.gender}
                          {p.contactInformation?.phone ? ` · ${p.contactInformation.phone}` : ''}
                        </p>
                      </div>
                      {isSelected && (
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
                          <Check className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Clinical Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add observations, IOP reading, or follow-up plan..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              icon={<Save className="h-4 w-4" />}
              disabled={!selectedId || isSaving}
              isLoading={isSaving}
              onClick={handleConfirmSave}
            >
              Save Report
            </Button>
          </div>
        </div>
      </div>

      <PatientFormModal
        open={addPatientOpen}
        onClose={() => setAddPatientOpen(false)}
        onSubmit={handleCreatePatient}
      />
    </>
  );
}

