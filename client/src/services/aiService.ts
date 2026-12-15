import axios from 'axios';
import type {
  AdvancedClassificationApiResponse,
  ClassificationApiResponse,
  SegmentationApiResponse,
} from '../types';

export const AI_API_URL =
  (import.meta.env.VITE_AI_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const aiClient = axios.create({
  baseURL: AI_API_URL,
  timeout: 60000,
});

function buildImageFormData(file: File): FormData {
  const formData = new FormData();
  formData.append('image', file, file.name || 'fundus.jpg');
  return formData;
}

export async function runSegmentation(file: File): Promise<SegmentationApiResponse> {
  const { data } = await aiClient.post<SegmentationApiResponse>(
    '/segment',
    buildImageFormData(file)
  );
  return data;
}

export async function runClassification(file: File): Promise<ClassificationApiResponse> {
  const { data } = await aiClient.post<ClassificationApiResponse>(
    '/classify',
    buildImageFormData(file)
  );
  return data;
}

export async function runAdvancedClassification(
  file: File
): Promise<AdvancedClassificationApiResponse> {
  const { data } = await aiClient.post<AdvancedClassificationApiResponse>(
    '/classify_advanced',
    buildImageFormData(file)
  );
  return data;
}

export function overlayBase64ToDataUrl(base64Str: string): string {
  if (!base64Str) return '';
  if (base64Str.startsWith('data:image/')) return base64Str;
  return `data:image/png;base64,${base64Str}`;
}

