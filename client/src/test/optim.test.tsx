import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  formatClassificationLabel,
  formatStageLabel,
  normalizeProbabilityPct,
  resolveMediaUrl,
} from '../utils/formatters';
import { AppLayout } from '../layouts/AppLayout';
import { ToastProvider } from '../components/Toast';
import { GlaucomaAnalysisPage } from '../features/analysis/GlaucomaAnalysisPage';
import { LoginPage } from '../features/auth/LoginPage';
import { SignupPage } from '../features/auth/SignupPage';
import * as aiService from '../services/aiService';
import { authService } from '../services/authService';
import { Button } from '../components/Button';

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'doc1',
      name: 'Dr. Kavya Rao',
      email: 'kavya@optim.health',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    isLoading: false,
    refreshUser: vi.fn(),
    setUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('Optim Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!globalThis.URL.createObjectURL) {
      globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-fundus');
      globalThis.URL.revokeObjectURL = vi.fn();
    }
  });

  it('maps Flutter AI labels and probabilities accurately', () => {
    expect(formatStageLabel('normal')).toBe('Normal');
    expect(formatStageLabel('early_glucoma')).toBe('Early');
    expect(formatStageLabel('advanced_glucoma')).toBe('Advanced');

    expect(formatClassificationLabel('Non-Glaucoma')).toBe('Healthy');
    expect(formatClassificationLabel('Glaucoma')).toBe('Glaucoma');

    expect(normalizeProbabilityPct(0.85)).toBeCloseTo(85);
    expect(normalizeProbabilityPct(92.4)).toBeCloseTo(92.4);
  });

  it('renders sidebar navigation without any VQA link', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ToastProvider>
          <AppLayout />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
    expect(screen.getByText('Glaucoma Analysis')).toBeInTheDocument();
    expect(screen.getByText('Patients')).toBeInTheDocument();
    expect(screen.getByText('EHR')).toBeInTheDocument();
    expect(screen.getByText('Analysis History')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.getByText(/log\s?out/i)).toBeInTheDocument();

    expect(screen.queryByText(/vqa/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/visual chatbot/i)).not.toBeInTheDocument();
  });

  it('runs all 3 AI endpoints in parallel and preserves results on partial failure', async () => {
    vi.spyOn(aiService, 'runSegmentation').mockResolvedValue({
      segmentation_overlay: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      cdr: 0.68,
      diagnosis: 'Glaucomatous',
    });
    vi.spyOn(aiService, 'runClassification').mockResolvedValue({
      predicted_class: 'Glaucoma',
      probabilities: { Glaucoma: 0.89, 'Non-Glaucoma': 0.11 },
    });
    vi.spyOn(aiService, 'runAdvancedClassification').mockRejectedValueOnce(
      new Error('Staging service timeout')
    );

    render(
      <MemoryRouter>
        <ToastProvider>
          <GlaucomaAnalysisPage />
        </ToastProvider>
      </MemoryRouter>
    );

    const input = screen.getByTestId('fundus-file-input');
    const file = new File(['dummy'], 'fundus.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });

    const analyzeBtn = screen.getByRole('button', { name: /run glaucoma analysis/i });
    fireEvent.click(analyzeBtn);

    await waitFor(() => {
      expect(screen.getByText('0.68')).toBeInTheDocument();
      expect(screen.getByText('Glaucomatous')).toBeInTheDocument();
      expect(screen.getByText(/Staging service timeout/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /retry advanced staging/i })).toBeInTheDocument();
    });
  });

  it('renders Continue with Google on Login and Signup pages while preserving existing fields', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByPlaceholderText('doctor@hospital.org')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(screen.getByText(/continue with google/i)).toBeInTheDocument();
    expect(screen.getByText(/forgot password\?/i)).toBeInTheDocument();

    render(
      <MemoryRouter initialEntries={['/signup']}>
        <ToastProvider>
          <SignupPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByPlaceholderText('Dr. Sarah Nair')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.getAllByText(/continue with google/i).length).toBeGreaterThanOrEqual(2);
  });

  it('resolves authorized backend proxy image URLs and preserves external/legacy URLs', () => {
    const tokenUrl = '/api/analyses/507f1f77bcf86cd799439011/images/original?token=abc.def.ghi';
    expect(resolveMediaUrl(tokenUrl)).toMatch(
      /^https?:\/\/.+\/api\/analyses\/507f1f77bcf86cd799439011\/images\/original\?token=abc\.def\.ghi$/
    );
    expect(resolveMediaUrl('https://res.cloudinary.com/demo/sample.png')).toBe(
      'https://res.cloudinary.com/demo/sample.png'
    );
    expect(resolveMediaUrl('/uploads/originals/legacy.png')).toMatch(
      /^https?:\/\/.+\/uploads\/originals\/legacy\.png$/
    );
  });

  it('supports one-click Login as Demo User without autofilling credentials and fixes inverted button contrast', async () => {
    const demoSpy = vi.spyOn(authService, 'demoLogin').mockResolvedValue({
      message: 'Login successful',
      user: {
        id: 'demo1',
        name: 'Optim Demo Clinician',
        email: 'demo@optim.health',
        isEmailVerified: true,
        isDemo: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    const emailInput = screen.getByPlaceholderText('doctor@hospital.org') as HTMLInputElement;
    const passwordInput = screen.getByPlaceholderText('Enter your password') as HTMLInputElement;
    expect(emailInput.value).toBe('');
    expect(passwordInput.value).toBe('');

    expect(screen.getByText('Explore Optim without creating an account.')).toBeInTheDocument();
    expect(screen.getByText(/do not upload real patient information/i)).toBeInTheDocument();

    const demoBtn = screen.getByRole('button', { name: /login as demo user/i });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(demoSpy).toHaveBeenCalledTimes(1);
    });
    expect(emailInput.value).toBe('');
    expect(passwordInput.value).toBe('');

    render(<Button variant="inverted">New Glaucoma Analysis</Button>);
    const invertedBtn = screen.getByRole('button', { name: /new glaucoma analysis/i });
    expect(invertedBtn.className).toContain('bg-white');
    expect(invertedBtn.className).toContain('text-blue-700');
    expect(invertedBtn.className).not.toContain('text-white');
    expect(invertedBtn.className).not.toContain('bg-blue-600');
  });
});

