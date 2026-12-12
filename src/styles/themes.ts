import type { ThemeId } from '../types';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: string;
  themeColor: string;
}

export const THEMES: ThemeOption[] = [
  { id: 'rose', label: 'Rosa (Clássico)', swatch: '#e0457b', themeColor: '#e0457b' },
  {
    id: 'ocean',
    label: 'Azul e Dourado',
    swatch: 'linear-gradient(135deg, #162b56 50%, #f5b922 50%)',
    themeColor: '#0f2042',
  },
  { id: 'mint', label: 'Verde Menta', swatch: '#0d9488', themeColor: '#0d9488' },
  { id: 'lavender', label: 'Lavanda', swatch: '#7c3aed', themeColor: '#7c3aed' },
  { id: 'dark', label: 'Modo Escuro', swatch: '#1e293b', themeColor: '#0f172a' },
];
