import { useEffect, useState } from 'react';

/**
 * The inspection a visitor is working on, kept outside the studio page.
 *
 * The studio's own state died with the page: a photo that had just been uploaded, the
 * readings typed next to it and the answer they produced all disappeared the moment the
 * visitor opened another section (Physics Lab, Model Lab, reports). This store keeps one
 * draft alive for the whole tab, so the photo and its numbers are still there on the way
 * back, and the rest of the app can show which panel is being worked on.
 */
export interface InspectionDraft {
  file: File | null;
  previewUrl: string | null;
  fileName: string | null;
  panelId: string;
  modelName: string;
  notes: string;
  voltage: string;
  current: string;
  irradiance: string;
  ambientTemp: string;
  result: any | null;
  resultDemo: boolean;
  resultTrial: boolean;
  resultOffline: boolean;
  updatedAt: number | null;
}

const EMPTY: InspectionDraft = {
  file: null,
  previewUrl: null,
  fileName: null,
  panelId: '',
  modelName: 'default',
  notes: '',
  voltage: '41.2',
  current: '12.5',
  irradiance: '1000',
  ambientTemp: '28',
  result: null,
  resultDemo: false,
  resultTrial: false,
  resultOffline: false,
  updatedAt: null,
};

let draft: InspectionDraft = { ...EMPTY };
const listeners = new Set<() => void>();

const emit = () => {
  listeners.forEach(listener => listener());
};

export const getInspectionDraft = (): InspectionDraft => draft;

export const subscribeInspectionDraft = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const updateInspectionDraft = (patch: Partial<InspectionDraft>): void => {
  draft = { ...draft, ...patch, updatedAt: Date.now() };
  emit();
};

/**
 * Replace the uploaded photo and release the previous preview, so a long session with
 * several uploads does not keep every image blob in memory. A new photo also drops the
 * answer that belonged to the old one.
 */
export const setDraftImage = (file: File | null): string | null => {
  if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
  const previewUrl = file ? URL.createObjectURL(file) : null;
  updateInspectionDraft({
    file,
    previewUrl,
    fileName: file?.name ?? null,
    result: null,
    resultDemo: false,
    resultTrial: false,
    resultOffline: false,
  });
  return previewUrl;
};

export const clearInspectionDraft = (): void => {
  if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
  draft = { ...EMPTY };
  emit();
};

/** Read the draft from a component and re-render when it changes. */
export const useInspectionDraft = (): InspectionDraft => {
  const [snapshot, setSnapshot] = useState<InspectionDraft>(draft);
  useEffect(() => subscribeInspectionDraft(() => setSnapshot(getInspectionDraft())), []);
  return snapshot;
};
