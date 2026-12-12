import { LocalDataProvider } from './localProvider';
import type { DataProvider } from './storageProvider';
import { hasSupabaseConfig, SupabaseDataProvider } from './supabaseProvider';

export const dataProvider: DataProvider = hasSupabaseConfig()
  ? new SupabaseDataProvider()
  : new LocalDataProvider();
