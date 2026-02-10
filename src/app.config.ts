/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { InjectionToken } from '@angular/core';

export interface GoogleMapsConfig {
  apiKey: string | null;
}

export const GOOGLE_MAPS_CONFIG = new InjectionToken<GoogleMapsConfig>('GOOGLE_MAPS_CONFIG', {
  providedIn: 'root',
  factory: () => ({
    // In a real app, you might use an environment variable.
    // For this demo, we'll assume it's set elsewhere or null.
    apiKey: (window as any).GOOGLE_MAPS_API_KEY ?? null,
  }),
});

// To satisfy other services that might be looking for Supabase config,
// we'll provide dummy values here. The app logic has shifted to mock data.
export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export const SUPABASE_CONFIG = new InjectionToken<SupabaseConfig>('SUPABASE_CONFIG', {
  providedIn: 'root',
  factory: () => ({
    url: '',
    anonKey: '',
  }),
});
