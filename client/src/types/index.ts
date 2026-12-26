export interface User {
  id: string;
  name: string;
  email: string;
  isEmailVerified: boolean;
  profilePicture?: string;
  hasGoogleLinked?: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface ContactInformation {
  phone: string;
  address: string;
  email?: string;
}

export interface Patient {
  _id: string;
  doctorId: string;
  patientCode: string;
  patientName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  contactInformation: ContactInformation;
  medicalHistory: string;
  lastExamAt: string | null;
  createdAt: string;
  updatedAt: string;
  analysisCount?: number;
  latestCdr?: number | null;
  latestClassification?: string | null;
  latestStage?: string | null;
  latestAnalysisDate?: string | null;
}

export interface SegmentationApiResponse {
  segmentation_overlay: string;
  cdr: number;
  diagnosis?: string;
}

export interface ClassificationApiResponse {
  predicted_class: string;
  probabilities?: Record<string, number>;
}

export interface AdvancedClassificationApiResponse {
  predicted_class: 'normal' | 'early_glucoma' | 'advanced_glucoma' | string;
  confidence?: number;
  probabilities?: Record<string, number>;
}

export interface SavedAnalysis {
  _id: string;
  doctorId: string;
  doctorName: string;
  patientId: Patient | string;
  originalImageUrl: string;
  segmentationOverlayUrl: string;
  segmentationMaskUrl?: string;
  segmentationResult: {
    cdr: number | null;
    diagnosis: string;
    available: boolean;
  };
  classificationResult: {
    predictedClass: string;
    probabilities: Record<string, number>;
    available: boolean;
  };
  advancedClassificationResult: {
    predictedClass: string;
    confidence: number | null;
    probabilities: Record<string, number>;
    available: boolean;
  };
  cdrValue: number | null;
  modelInfo: string;
  notes: string;
  analysisDate: string;
  createdAt: string;
}

export interface DashboardStatsResponse {
  stats: {
    totalPatients: number;
    totalAnalyses: number;
    glaucomaCases: number;
    healthyCases: number;
  };
  recentAnalyses: SavedAnalysis[];
  recentPatients: Patient[];
  cdrTrend: Array<{
    id: string;
    date: string;
    cdr: number;
    patientName: string;
    patientCode: string;
    classification: string;
  }>;
}

