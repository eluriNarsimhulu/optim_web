export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatStageLabel(raw?: string | null): 'Normal' | 'Early' | 'Advanced' | string {
  if (!raw) return '—';
  const lower = raw.toLowerCase();
  if (lower === 'normal') return 'Normal';
  if (lower === 'early_glucoma' || lower === 'early_glaucoma' || lower === 'early') return 'Early';
  if (lower === 'advanced_glucoma' || lower === 'advanced_glaucoma' || lower === 'advanced') {
    return 'Advanced';
  }
  return raw;
}

export function formatClassificationLabel(raw?: string | null): string {
  if (!raw) return '—';
  const lower = raw.toLowerCase();
  if (lower.includes('non') || lower.includes('healthy') || lower === 'normal') {
    return 'Healthy';
  }
  if (lower.includes('glaucoma') || lower.includes('glucoma')) {
    return 'Glaucoma';
  }
  return raw;
}

export function normalizeProbabilityPct(value: number): number {
  const pct = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, pct));
}

export function getRiskTone(label?: string | null): 'healthy' | 'warning' | 'danger' | 'neutral' {
  if (!label) return 'neutral';
  const l = label.toLowerCase();
  if (l.includes('non') || l.includes('healthy') || l === 'normal') return 'healthy';
  if (l.includes('early')) return 'warning';
  if (l.includes('glaucoma') || l.includes('glucoma') || l.includes('advanced')) return 'danger';
  return 'neutral';
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';
  const origin = apiBase.replace(/\/api\/?$/, '');
  return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (typeof err === 'object' && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    if (maybeAxios.response?.data?.error) return maybeAxios.response.data.error;
    if (maybeAxios.response?.data?.message) return maybeAxios.response.data.message;
    if (maybeAxios.message) return maybeAxios.message;
  }
  return fallback;
}

