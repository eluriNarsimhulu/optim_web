import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  UserPlus,
  Users,
  Edit2,
  Trash2,
  FolderHeart,
  Phone,
} from 'lucide-react';
import { patientService, type PatientPayload } from '../../services/patientService';
import type { Patient } from '../../types';
import { Card, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PatientFormModal } from './PatientFormModal';
import { useToast } from '../../components/Toast';
import {
  extractErrorMessage,
  formatClassificationLabel,
  formatDate,
  getRiskTone,
} from '../../utils/formatters';

export function PatientsPage() {
  const { showToast } = useToast();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('lastExam');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [deletingPatient, setDeletingPatient] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await patientService.list(search, sort);
      setPatients(list);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to fetch patients'));
    } finally {
      setLoading(false);
    }
  }, [search, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPatients();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadPatients]);

  const handleSave = async (payload: PatientPayload) => {
    if (editingPatient) {
      await patientService.update(editingPatient._id, payload);
      showToast('Patient record updated');
    } else {
      await patientService.create(payload);
      showToast('Patient created');
    }
    await loadPatients();
  };

  const handleDelete = async () => {
    if (!deletingPatient) return;
    setDeleting(true);
    try {
      await patientService.remove(deletingPatient._id);
      showToast('Patient and associated analyses deleted');
      setDeletingPatient(null);
      await loadPatients();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete patient'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Patient Directory</h2>
          <p className="text-sm text-slate-500">
            Manage your patients and open their Electronic Health Records
          </p>
        </div>
        <Button
          icon={<UserPlus className="h-4 w-4" />}
          onClick={() => {
            setEditingPatient(null);
            setModalOpen(true);
          }}
        >
          Add Patient
        </Button>
      </div>

      {/* Search & Sort Bar */}
      <Card>
        <CardBody className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by patient name, code (P-00001), or phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="lastExam">Sort: Latest Exam</option>
            <option value="created">Sort: Recently Added</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </CardBody>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading patients..." />
      ) : error ? (
        <Card>
          <CardBody className="py-10 text-center">
            <p className="text-sm text-rose-600">{error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={loadPatients}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : patients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={search ? 'No matching patients' : 'No patients added yet'}
          description={
            search
              ? 'Try adjusting your search query.'
              : 'Add your first patient record to start tracking glaucoma screenings and EHR history.'
          }
          action={
            !search && (
              <Button
                icon={<UserPlus className="h-4 w-4" />}
                onClick={() => {
                  setEditingPatient(null);
                  setModalOpen(true);
                }}
              >
                Add First Patient
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3.5">Patient</th>
                  <th className="px-4 py-3.5">Demographics</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Screenings</th>
                  <th className="px-4 py-3.5">Latest Result</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((patient) => {
                  const latestCls = formatClassificationLabel(patient.latestClassification);
                  return (
                    <tr key={patient._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <Link
                          to={`/ehr/${patient._id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {patient.patientName}
                        </Link>
                        <p className="text-xs font-medium text-slate-500">
                          {patient.patientCode}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-slate-600">
                        {patient.age} yrs · {patient.gender}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        {patient.contactInformation?.phone ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {patient.contactInformation.phone}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-semibold text-slate-800">
                          {patient.analysisCount || 0}
                        </span>
                        <span className="ml-1.5 text-xs text-slate-500">
                          {patient.lastExamAt ? `(${formatDate(patient.lastExamAt)})` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {patient.latestClassification ? (
                          <div className="flex items-center gap-2">
                            <Badge
                              tone={
                                getRiskTone(latestCls) === 'healthy'
                                  ? 'healthy'
                                  : getRiskTone(latestCls) === 'danger'
                                    ? 'danger'
                                    : 'neutral'
                              }
                            >
                              {latestCls}
                            </Badge>
                            {patient.latestCdr !== null && patient.latestCdr !== undefined && (
                              <span className="text-xs font-semibold text-slate-600">
                                CDR {patient.latestCdr.toFixed(2)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No exams</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/ehr/${patient._id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                          >
                            <FolderHeart className="h-3.5 w-3.5" />
                            EHR
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPatient(patient);
                              setModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            aria-label={`Edit ${patient.patientName}`}
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPatient(patient)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Delete ${patient.patientName}`}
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
        </Card>
      )}

      <PatientFormModal
        open={modalOpen}
        initialPatient={editingPatient}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deletingPatient)}
        title="Delete Patient Record"
        message={`Are you sure you want to delete ${deletingPatient?.patientName} (${deletingPatient?.patientCode}) and all associated glaucoma analyses? This cannot be undone.`}
        confirmLabel="Delete Patient"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeletingPatient(null)}
      />
    </div>
  );
}

