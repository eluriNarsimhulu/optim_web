import { useEffect, useState, type FormEvent } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Button } from '../../components/Button';
import type { Patient } from '../../types';
import type { PatientPayload } from '../../services/patientService';
import { extractErrorMessage } from '../../utils/formatters';

interface PatientFormModalProps {
  open: boolean;
  initialPatient?: Patient | null;
  onClose: () => void;
  onSubmit: (payload: PatientPayload) => Promise<void>;
}

export function PatientFormModal({
  open,
  initialPatient,
  onClose,
  onSubmit,
}: PatientFormModalProps) {
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (initialPatient) {
        setPatientName(initialPatient.patientName || '');
        setAge(String(initialPatient.age ?? ''));
        setGender(initialPatient.gender || 'Male');
        setPhone(initialPatient.contactInformation?.phone || '');
        setEmail(initialPatient.contactInformation?.email || '');
        setAddress(initialPatient.contactInformation?.address || '');
        setMedicalHistory(initialPatient.medicalHistory || '');
      } else {
        setPatientName('');
        setAge('');
        setGender('Male');
        setPhone('');
        setEmail('');
        setAddress('');
        setMedicalHistory('');
      }
    }
  }, [open, initialPatient]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAge = Number(age);
    if (!patientName.trim()) {
      setError('Patient name is required.');
      return;
    }
    if (!age || Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 150) {
      setError('Please enter a valid age between 0 and 150.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        patientName: patientName.trim(),
        age: parsedAge,
        gender,
        contactInformation: {
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
        },
        medicalHistory: medicalHistory.trim(),
      });
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save patient'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {initialPatient ? 'Edit Patient Record' : 'Add New Patient'}
            </h3>
            <p className="text-xs text-slate-500">
              {initialPatient
                ? `Updating ${initialPatient.patientCode}`
                : 'A unique patient code will be assigned automatically'}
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="e.g., Meera Nair"
              required
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Age <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                max={150}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="58"
                required
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Contact Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="City, State"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Medical History &amp; Clinical Notes
            </label>
            <textarea
              rows={3}
              value={medicalHistory}
              onChange={(e) => setMedicalHistory(e.target.value)}
              placeholder="Intraocular pressure notes, family history, medications, comorbidities..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {initialPatient ? 'Save Changes' : 'Create Patient'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

