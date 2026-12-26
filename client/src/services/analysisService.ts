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

export interface DirectUploadSignatureResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  fullPublicId: string;
  resourceType: string;
  deliveryType: string;
  analysisId: string;
  uploadReceiptToken: string;
}

export interface DirectUploadedAssetPayload {
  publicId: string;
  assetId?: string;
  resourceType?: string;
  format?: string;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
  version?: number | null;
}

export const VERCEL_SAFE_DIRECT_UPLOAD_THRESHOLD_BYTES = 3.5 * 1024 * 1024;

export const analysisService = {
  async getUploadSignature(kind: 'original' | 'overlay' | 'mask' = 'original') {
    const { data } = await api.post<DirectUploadSignatureResponse>(
      '/analyses/upload-signature',
      { kind }
    );
    return data;
  },

  async uploadDirectToCloudinary(
    file: File,
    sig: DirectUploadSignatureResponse
  ): Promise<DirectUploadedAssetPayload> {
    const cloudForm = new FormData();
    cloudForm.append('file', file);
    cloudForm.append('api_key', sig.apiKey);
    cloudForm.append('timestamp', String(sig.timestamp));
    cloudForm.append('signature', sig.signature);
    cloudForm.append('folder', sig.folder);
    cloudForm.append('public_id', sig.publicId);
    cloudForm.append('type', sig.deliveryType);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/image/upload`,
      {
        method: 'POST',
        body: cloudForm,
      }
    );

    const payload = await response.json();
    if (!response.ok || !payload?.public_id) {
      const msg =
        payload?.error?.message ||
        `Direct image upload failed (HTTP ${response.status})`;
      throw new Error(msg);
    }

    return {
      publicId: String(payload.public_id),
      assetId: payload.asset_id ? String(payload.asset_id) : '',
      resourceType: payload.resource_type ? String(payload.resource_type) : 'image',
      format: payload.format ? String(payload.format) : '',
      width: typeof payload.width === 'number' ? payload.width : null,
      height: typeof payload.height === 'number' ? payload.height : null,
      bytes: typeof payload.bytes === 'number' ? payload.bytes : null,
      version: typeof payload.version === 'number' ? payload.version : null,
    };
  },

  async saveAnalysis(payload: FormData | Record<string, unknown>) {
    const { data } = await api.post<{ analysis: SavedAnalysis }>(
      '/analyses',
      payload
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

