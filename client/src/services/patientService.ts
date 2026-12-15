import { api } from './api';
import type { Patient, SavedAnalysis } from '../types';

export interface PatientPayload {
  patientName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  contactInformation: {
    phone: string;
    address: string;
    email?: string;
  };
  medicalHistory: string;
}

export const patientService = {
  async list(search = '', sort = 'lastExam') {
    const { data } = await api.get<{ patients: Patient[] }>('/patients', {
      params: { search, sort },
    });
    return data.patients;
  },

  async create(payload: PatientPayload) {
    const { data } = await api.post<{ patient: Patient }>('/patients', payload);
    return data.patient;
  },

  async getById(id: string) {
    const { data } = await api.get<{ patient: Patient }>(`/patients/${id}`);
    return data.patient;
  },

  async update(id: string, payload: Partial<PatientPayload>) {
    const { data } = await api.put<{ patient: Patient }>(`/patients/${id}`, payload);
    return data.patient;
  },

  async remove(id: string) {
    const { data } = await api.delete<{ message: string }>(`/patients/${id}`);
    return data;
  },

  async getAnalyses(id: string) {
    const { data } = await api.get<{ patient: Patient; analyses: SavedAnalysis[] }>(
      `/patients/${id}/analyses`
    );
    return data;
  },
};

