import { api } from './api';
import type { SavedAnalysis } from '../types';

export interface ListAnalysesParams {
  search?: string;
  classification?: string;
  stage?: string;
  sortBy?: 'date' | 'cdr';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface ListAnalysesResponse {
  analyses: SavedAnalysis[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const analysisService = {
  async saveAnalysis(formData: FormData) {
    const { data } = await api.post<{ analysis: SavedAnalysis }>(
      '/analyses',
      formData
    );
    return data.analysis;
  },

  async list(params: ListAnalysesParams) {
    const { data } = await api.get<ListAnalysesResponse>('/analyses', { params });
    return data;
  },

  async getById(id: string) {
    const { data } = await api.get<{ analysis: SavedAnalysis }>(`/analyses/${id}`);
    return data.analysis;
  },

  async remove(id: string) {
    const { data } = await api.delete<{ message: string }>(`/analyses/${id}`);
    return data;
  },
};

