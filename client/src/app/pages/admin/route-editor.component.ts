import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoogleMap, MapMarker, MapPolyline } from '@angular/google-maps';
import { environment } from '../../../environments/environment';
import { ApiService, errorMessage } from '../../core/api.service';
import { GoogleMapsLoader } from '../../core/google-maps-loader.service';
import { Bus, LatLng, Stop } from '../../core/models';
import { decodePolyline } from '../../core/polyline';
import { AdminStore } from './admin.store';

const MAX_STOPS = 25;

/**
 * Click the map to drop numbered stops for a bus, drag to adjust, then snap the route to roads
 * with google.maps.DirectionsService and save stops + encoded polyline to the server.
 */
@Component({
  selector: 'app-route-editor',
  imports: [FormsModule, GoogleMap, MapMarker, MapPolyline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-3">
      <aside class="space-y-4">
        <section class="card space-y-3">
          <label class="block">
            <span class="label">Bus</span>
            <select class="input" [ngModel]="busId()" (ngModelChange)="selectBus($event)">
              <option [ngValue]="null">Choose a bus…</option>
              @for (b of store.buses(); track b.id) {
                <option [ngValue]="b.id">Bus {{ b.busNumber }} ({{ b.stops.length }} stops)</option>
              }
            </select>
          </label>
          @if (bus()) {
            <div class="grid grid-cols-2 gap-2">
              <label class="block">
                <span class="label">Source</span>
                <input class="input" [ngModel]="source()" (ngModelChange)="source.set($event); markDirty()" placeholder="e.g. Depot" />
              </label>
              <label class="block">
                <span class="label">Destination</span>
                <input class="input" [ngModel]="destination()" (ngModelChange)="destination.set($event); markDirty()" placeholder="e.g. School" />
              </label>
            </div>
            <p class="text-xs text-slate-500">Click the map to add a stop. Drag a pin to move it.</p>
          }
        </section>

        @if (bus()) {
          <section class="card">
            <div class="mb-2 flex items-center justify-between">
              <h2 class="card-title">Stops ({{ stops().length }}/{{ maxStops }})</h2>
              @if (stops().length) {
                <button class="btn-ghost text-red-600" (click)="clearStops()">Clear all</button>
              }
            </div>
            @if (!stops().length) {
              <p class="text-sm text-slate-500">No stops yet.</p>
            }
            <ol class="space-y-2">
              @for (s of stops(); track $index; let i = $index; let first = $first; let last = $last) {
                <li class="rounded-lg border border-slate-200 p-2">
                  <div class="flex items-center gap-2">
                    <span class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-800 text-xs font-bold text-white">{{ i + 1 }}</span>
                    <input class="input py-1" [ngModel]="s.name" (ngModelChange)="patchStop(i, { name: $event })" placeholder="Stop name" />
                    <input class="input w-32 py-1" type="time" [ngModel]="s.arrivalTime" (ngModelChange)="patchStop(i, { arrivalTime: $event })" title="Scheduled arrival" />
                  </div>
                  <div class="mt-1 flex justify-end gap-1">
                    <button class="btn-ghost" [disabled]="first" (click)="move(i, -1)" title="Move up">↑</button>
                    <button class="btn-ghost" [disabled]="last" (click)="move(i, 1)" title="Move down">↓</button>
                    <button class="btn-ghost text-red-600" (click)="removeStop(i)">Remove</button>
                  </div>
                </li>
              }
            </ol>
          </section>

          <section class="card space-y-2">
            <p class="text-sm" [class.text-emerald-700]="routeFresh()" [class.text-amber-700]="!routeFresh()">
              @if (stops().length < 2) {
                Add at least two stops to draw a route.
              } @else if (routeFresh()) {
                ✓ Route follows the roads.
              } @else {
                Route needs to be snapped to roads.
              }
            </p>
            <div class="flex gap-2">
              <button class="btn-secondary flex-1" [disabled]="stops().length < 2 || computing() || !loader.ready()" (click)="computeRoute()">
                {{ computing() ? 'Computing…' : 'Snap to roads' }}
              </button>
              <button class="btn-primary flex-1" [disabled]="!dirty() || saving()" (click)="save()">
                {{ saving() ? 'Saving…' : 'Save route' }}
              </button>
            </div>
            @if (message()) {
              <p class="text-sm" [class.text-red-600]="isError()" [class.text-emerald-700]="!isError()">{{ message() }}</p>
            }
          </section>
        }
      </aside>

      <div class="lg:col-span-2">
        @if (loader.ready()) {
          <google-map width="100%" height="640px" [center]="center" [zoom]="13" [options]="mapOptions" (mapClick)="addStop($event)">
            @if (previewPath().length > 1) {
              <map-polyline [path]="previewPath()" [options]="polylineOptions()" />
            }
            @for (s of stops(); track $index; let i = $index) {
              <map-marker
                [position]="{ lat: s.lat, lng: s.lng }"
                [label]="{ text: '' + (i + 1), color: 'white', fontWeight: '700', fontSize: '12px' }"
                [title]="s.name"
                [icon]="stopIcon()"
                [options]="{ draggable: true }"
                (mapDragend)="moveStop(i, $event)"
              />
            }
          </google-map>
        } @else {
          <div class="flex h-[640px] items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">{{ loader.error() ?? 'Loading map…' }}</div>
        }
      </div>
    </div>
  `,
})
export class RouteEditorComponent {
  protected readonly store = inject(AdminStore);
  protected readonly loader = inject(GoogleMapsLoader);
  private readonly api = inject(ApiService);
  private readonly map = viewChild(GoogleMap);

  protected readonly maxStops = MAX_STOPS;
  protected readonly center = environment.defaultCenter;
  protected readonly mapOptions: google.maps.MapOptions = { streetViewControl: false, mapTypeControl: false, clickableIcons: false, draggableCursor: 'crosshair' };

  protected readonly busId = signal<string | null>(null);
  protected readonly bus = computed<Bus | null>(() => this.store.buses().find((b) => b.id === this.busId()) ?? null);
  protected readonly stops = signal<Stop[]>([]);
  protected readonly polyline = signal<string | null>(null);
  protected readonly source = signal('');
  protected readonly destination = signal('');
  /** True when the saved/computed polyline matches the current stops. */
  protected readonly routeFresh = signal(false);
  protected readonly dirty = signal(false);
  protected readonly computing = signal(false);
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly isError = signal(false);

  protected readonly previewPath = computed<LatLng[]>(() => {
    const decoded = this.routeFresh() ? decodePolyline(this.polyline()) : [];
    return decoded.length > 1 ? decoded : this.stops().map((s) => ({ lat: s.lat, lng: s.lng }));
  });
  protected readonly polylineOptions = computed<google.maps.PolylineOptions>(() =>
    this.routeFresh()
      ? { strokeColor: '#2563eb', strokeOpacity: 0.85, strokeWeight: 5 }
      : { strokeColor: '#64748b', strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.8, scale: 3 }, offset: '0', repeat: '14px' }] },
  );

  constructor() {
    this.loader.load().catch(() => {});
    // Fit the map to the loaded route when a bus is picked.
    effect(() => {
      const map = this.map();
      const id = this.busId();
      if (!map || !id) return;
      const pts = untracked(() => this.previewPath());
      if (pts.length === 1) map.panTo(pts[0]);
      if (pts.length > 1) {
        const bounds = new google.maps.LatLngBounds();
        pts.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 60);
      }
    });
  }

  protected selectBus(id: string | null): void {
    if (this.dirty() && !confirm('Discard unsaved changes to this route?')) return;
    this.busId.set(id);
    const bus = this.store.buses().find((b) => b.id === id);
    this.stops.set(bus ? bus.stops.map((s) => ({ ...s })) : []);
    this.polyline.set(bus?.routePolyline ?? null);
    this.routeFresh.set(!!bus?.routePolyline);
    this.source.set(bus?.source ?? '');
    this.destination.set(bus?.destination ?? '');
    this.dirty.set(false);
    this.message.set(null);
  }

  protected addStop(event: google.maps.MapMouseEvent): void {
    if (!this.bus() || !event.latLng) return;
    if (this.stops().length >= MAX_STOPS) {
      this.notify(`A route can have at most ${MAX_STOPS} stops.`, true);
      return;
    }
    const n = this.stops().length + 1;
    this.stops.update((list) => [...list, { id: null, name: `Stop ${n}`, lat: event.latLng!.lat(), lng: event.latLng!.lng(), arrivalTime: null }]);
    this.routeChanged();
  }

  protected moveStop(index: number, event: google.maps.MapMouseEvent): void {
    if (!event.latLng) return;
    this.patchStop(index, { lat: event.latLng.lat(), lng: event.latLng.lng() });
    this.routeChanged();
  }

  protected patchStop(index: number, patch: Partial<Stop>): void {
    this.stops.update((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));
    this.markDirty();
  }

  protected move(index: number, delta: number): void {
    this.stops.update((list) => {
      const copy = [...list];
      const [item] = copy.splice(index, 1);
      copy.splice(index + delta, 0, item);
      return copy;
    });
    this.routeChanged();
  }

  protected removeStop(index: number): void {
    this.stops.update((list) => list.filter((_, i) => i !== index));
    this.routeChanged();
  }

  protected clearStops(): void {
    if (!confirm('Remove all stops from this route?')) return;
    this.stops.set([]);
    this.routeChanged();
  }

  protected markDirty(): void {
    this.dirty.set(true);
  }

  /** Asks Google Directions for a driving route through every stop, in order. */
  protected async computeRoute(): Promise<boolean> {
    const stops = this.stops();
    if (stops.length < 2) return false;
    this.computing.set(true);
    try {
      const result = await new google.maps.DirectionsService().route({
        origin: { lat: stops[0].lat, lng: stops[0].lng },
        destination: { lat: stops.at(-1)!.lat, lng: stops.at(-1)!.lng },
        waypoints: stops.slice(1, -1).map((s) => ({ location: { lat: s.lat, lng: s.lng }, stopover: true })),
        travelMode: google.maps.TravelMode.DRIVING,
        optimizeWaypoints: false,
      });
      const encoded = result.routes[0]?.overview_polyline;
      if (!encoded) throw new Error('No route found');
      this.polyline.set(encoded);
      this.routeFresh.set(true);
      this.markDirty();
      this.notify('Route snapped to roads.', false);
      return true;
    } catch (e) {
      this.notify(`Could not compute a road route: ${(e as Error).message ?? e}`, true);
      return false;
    } finally {
      this.computing.set(false);
    }
  }

  protected async save(): Promise<void> {
    const bus = this.bus();
    if (!bus) return;
    const stops = this.stops();
    if (stops.some((s) => !s.name?.trim())) {
      this.notify('Every stop needs a name.', true);
      return;
    }
    if (stops.length >= 2 && !this.routeFresh() && this.loader.ready()) {
      if (!(await this.computeRoute())) return;
    }
    this.saving.set(true);
    this.api
      .saveRoute(bus.id, {
        stops: stops.map((s) => ({ ...s, arrivalTime: s.arrivalTime || null })),
        routePolyline: stops.length >= 2 && this.routeFresh() ? this.polyline() : null,
        source: this.source(),
        destination: this.destination(),
      })
      .subscribe({
        next: (saved) => {
          this.store.upsertBus(saved);
          this.stops.set(saved.stops.map((s) => ({ ...s })));
          this.dirty.set(false);
          this.saving.set(false);
          this.notify('Route saved.', false);
        },
        error: (err) => {
          this.saving.set(false);
          this.notify(errorMessage(err), true);
        },
      });
  }

  protected stopIcon(): google.maps.Symbol {
    return { path: google.maps.SymbolPath.CIRCLE, scale: 12, fillColor: '#1e40af', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 };
  }

  private routeChanged(): void {
    this.routeFresh.set(false);
    this.markDirty();
  }

  private notify(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}
