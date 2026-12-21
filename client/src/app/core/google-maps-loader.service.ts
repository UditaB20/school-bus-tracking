import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

/** Loads the Google Maps JavaScript API once, on first use. `ready` flips to true when it's available. */
@Injectable({ providedIn: 'root' })
export class GoogleMapsLoader {
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly hasKey = !!environment.googleMapsApiKey && !environment.googleMapsApiKey.startsWith('YOUR_');
  private loading?: Promise<void>;

  load(): Promise<void> {
    if (typeof google !== 'undefined' && google.maps?.Map) {
      this.ready.set(true);
      return Promise.resolve();
    }
    if (this.loading) return this.loading;
    if (!this.hasKey) {
      this.error.set('Google Maps API key is not set. Add it to src/environments/environment.ts.');
    }
    this.loading = new Promise<void>((resolve, reject) => {
      const callback = '__busTrackerMapsReady';
      (window as unknown as Record<string, unknown>)[callback] = () => {
        this.ready.set(true);
        resolve();
      };
      const script = document.createElement('script');
      const key = this.hasKey ? `key=${encodeURIComponent(environment.googleMapsApiKey)}&` : '';
      script.src = `https://maps.googleapis.com/maps/api/js?${key}v=weekly&loading=async&callback=${callback}`;
      script.async = true;
      script.onerror = () => {
        this.error.set('Could not load Google Maps.');
        reject(new Error('Google Maps failed to load'));
      };
      document.head.appendChild(script);
    });
    return this.loading;
  }
}
