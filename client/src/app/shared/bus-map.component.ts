import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, viewChild } from '@angular/core';
import { GoogleMap, MapMarker, MapPolyline } from '@angular/google-maps';
import { environment } from '../../environments/environment';
import { GoogleMapsLoader } from '../core/google-maps-loader.service';
import { Bus, LatLng } from '../core/models';
import { decodePolyline } from '../core/polyline';

export interface BusMarker {
  id: string;
  busNumber: string;
  lat: number;
  lng: number;
  isActive: boolean;
}

const BUS_SVG = (color: string) =>
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 38 38">
      <circle cx="19" cy="19" r="17" fill="${color}" stroke="white" stroke-width="3"/>
      <rect x="11" y="10" width="16" height="15" rx="3" fill="white"/>
      <rect x="13" y="12" width="12" height="6" rx="1" fill="${color}"/>
      <circle cx="14.5" cy="27" r="2" fill="white"/><circle cx="23.5" cy="27" r="2" fill="white"/>
    </svg>`,
  );

/**
 * Read-only map used by the admin God View, the parent dashboard and the driver dashboard.
 * With `routeBus` set it draws only that bus's road-snapped route and numbered stops.
 */
@Component({
  selector: 'app-bus-map',
  imports: [GoogleMap, MapMarker, MapPolyline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loader.ready()) {
      <google-map
        width="100%"
        [height]="height()"
        [center]="defaultCenter"
        [zoom]="12"
        [options]="mapOptions"
      >
        @if (path().length > 1) {
          <map-polyline [path]="path()" [options]="polylineOptions()" />
        }
        @for (stop of stops(); track stop.id ?? $index; let i = $index) {
          <map-marker
            [position]="{ lat: stop.lat, lng: stop.lng }"
            [title]="stop.name + (stop.arrivalTime ? ' (' + stop.arrivalTime + ')' : '')"
            [label]="{ text: '' + (i + 1), color: 'white', fontSize: '11px', fontWeight: '700' }"
            [icon]="stopIcon(stop.id === highlightStopId())"
          />
        }
        @for (bus of buses(); track bus.id) {
          <map-marker
            [position]="{ lat: bus.lat, lng: bus.lng }"
            [title]="'Bus ' + bus.busNumber + (bus.isActive ? '' : ' (off shift)')"
            [icon]="bus.isActive ? activeIcon : inactiveIcon"
            [options]="{ zIndex: 1000 }"
            (mapClick)="busSelected.emit(bus.id)"
          />
        }
      </google-map>
    } @else {
      <div
        class="flex items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500"
        [style.height]="height()"
      >
        {{ loader.error() ?? 'Loading map…' }}
      </div>
    }
    @if (loader.ready() && loader.error()) {
      <p class="mt-1 text-xs text-amber-700">{{ loader.error() }}</p>
    }
  `,
})
export class BusMapComponent {
  protected readonly loader = inject(GoogleMapsLoader);
  private readonly map = viewChild(GoogleMap);

  readonly routeBus = input<Bus | null>(null);
  readonly buses = input<BusMarker[]>([]);
  readonly highlightStopId = input<string | null>(null);
  readonly height = input('480px');
  /** Keep the selected bus centred as it moves. */
  readonly follow = input(false);
  readonly busSelected = output<string>();

  protected readonly defaultCenter = environment.defaultCenter;
  protected readonly mapOptions: google.maps.MapOptions = {
    streetViewControl: false,
    mapTypeControl: false,
    fullscreenControl: true,
    clickableIcons: false,
  };
  protected readonly activeIcon = BUS_SVG('#f59e0b');
  protected readonly inactiveIcon = BUS_SVG('#94a3b8');

  protected readonly stops = computed(() => this.routeBus()?.stops ?? []);
  protected readonly path = computed<LatLng[]>(() => {
    const bus = this.routeBus();
    if (!bus) return [];
    const decoded = decodePolyline(bus.routePolyline);
    return decoded.length > 1 ? decoded : bus.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
  });
  protected readonly polylineOptions = computed<google.maps.PolylineOptions>(() => ({
    strokeColor: '#2563eb',
    strokeOpacity: this.routeBus()?.routePolyline ? 0.85 : 0.4,
    strokeWeight: 5,
  }));

  private fittedFor: string | null = null;

  constructor() {
    this.loader.load().catch(() => {});

    // Fit the view when the selected route changes, or to the fleet the first time it appears.
    effect(() => {
      const map = this.map();
      const bus = this.routeBus();
      const markers = this.buses();
      if (!map || !this.loader.ready()) return;
      const key = bus ? `route:${bus.id}:${bus.stops.length}:${bus.routePolyline?.length ?? 0}` : markers.length ? 'fleet' : null;
      if (!key || key === this.fittedFor) return;
      const points: LatLng[] = bus ? [...this.path(), ...markers] : markers;
      if (!points.length) return;
      this.fittedFor = key;
      if (points.length === 1) {
        map.panTo(points[0]);
        return;
      }
      const bounds = new google.maps.LatLngBounds();
      points.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, 48);
    });

    effect(() => {
      const map = this.map();
      if (!map || !this.follow()) return;
      const first = this.buses()[0];
      if (first) map.panTo({ lat: first.lat, lng: first.lng });
    });
  }

  protected stopIcon(highlight: boolean): google.maps.Symbol {
    return {
      path: google.maps.SymbolPath.CIRCLE,
      scale: highlight ? 13 : 11,
      fillColor: highlight ? '#16a34a' : '#1e40af',
      fillOpacity: 1,
      strokeColor: '#ffffff',
      strokeWeight: 2,
    };
  }
}
