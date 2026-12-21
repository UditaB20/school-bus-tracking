import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, errorMessage } from '../../core/api.service';
import { BulletinStore } from '../../core/bulletin.store';
import { Bus, LatLng } from '../../core/models';
import { decodePolyline, densify, haversineMeters } from '../../core/polyline';
import { WebsocketService } from '../../core/websocket.service';
import { AppHeaderComponent } from '../../shared/app-header.component';
import { BulletinPanelComponent } from '../../shared/bulletin-panel.component';
import { BusMapComponent, BusMarker } from '../../shared/bus-map.component';

const LOCATION_DESTINATION = '/app/bus.updateLocation';
/** Send at most every 3 s, unless the bus moved more than 25 m. */
const MIN_INTERVAL_MS = 3000;
const MIN_DISTANCE_M = 25;

@Component({
  selector: 'app-driver-dashboard',
  imports: [AppHeaderComponent, BusMapComponent, BulletinPanelComponent, DatePipe, DecimalPipe],
  providers: [BulletinStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-header title="Driver" />
    <main class="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-3">
      <div class="space-y-4 lg:col-span-1">
        @if (loadError()) {
          <section class="card text-sm text-slate-600">{{ loadError() }}</section>
        }
        @if (bus(); as b) {
          <section class="card space-y-4">
            <div>
              <p class="text-xs text-slate-500 uppercase">Your bus</p>
              <p class="text-2xl font-bold">{{ b.busNumber }}</p>
              <p class="text-sm text-slate-600">{{ b.source || 'Start' }} → {{ b.destination || 'End' }}</p>
            </div>

            <button
              class="w-full rounded-xl py-4 text-lg font-bold text-white shadow transition"
              [class.bg-emerald-600]="!onShift()"
              [class.hover:bg-emerald-700]="!onShift()"
              [class.bg-red-600]="onShift()"
              [class.hover:bg-red-700]="onShift()"
              [disabled]="busy()"
              (click)="toggleShift()"
            >
              {{ busy() ? 'Please wait…' : onShift() ? 'End Shift' : 'Start Shift' }}
            </button>

            <dl class="grid grid-cols-2 gap-2 text-sm">
              <dt class="text-slate-500">Status</dt>
              <dd class="font-medium" [class.text-emerald-700]="onShift()">{{ onShift() ? 'On shift, sharing location' : 'Off shift' }}</dd>
              <dt class="text-slate-500">Source</dt>
              <dd>{{ simulating() ? 'Simulated drive' : 'Device GPS' }}</dd>
              <dt class="text-slate-500">Last sent</dt>
              <dd>{{ lastSentAt() ? (lastSentAt() | date: 'h:mm:ss a') : '—' }}</dd>
              <dt class="text-slate-500">Position</dt>
              <dd>
                @if (position(); as p) {
                  {{ p.lat | number: '1.5-5' }}, {{ p.lng | number: '1.5-5' }}
                } @else {
                  —
                }
              </dd>
              @if (accuracy() !== null) {
                <dt class="text-slate-500">Accuracy</dt>
                <dd>±{{ accuracy() | number: '1.0-0' }} m</dd>
              }
              <dt class="text-slate-500">Updates sent</dt>
              <dd>{{ sentCount() }}</dd>
            </dl>

            @if (gpsError()) {
              <p class="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{{ gpsError() }}</p>
            }
            @if (serverError()) {
              <p class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{{ serverError() }}</p>
            }

            @if (routePath().length > 1) {
              <label class="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" [checked]="simulating()" [disabled]="!onShift()" (change)="toggleSimulation()" />
                Demo mode: simulate driving the route
              </label>
            }
          </section>

          <section class="card">
            <h2 class="card-title mb-2">Stops</h2>
            @if (!b.stops.length) {
              <p class="text-sm text-slate-500">No route has been set for this bus yet.</p>
            }
            <ol class="space-y-1 text-sm">
              @for (s of b.stops; track s.id; let i = $index) {
                <li class="flex justify-between gap-2">
                  <span><span class="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-800 text-[11px] text-white">{{ i + 1 }}</span>{{ s.name }}</span>
                  <span class="text-slate-500">{{ s.arrivalTime }}</span>
                </li>
              }
            </ol>
          </section>
        }
      </div>

      <div class="space-y-4 lg:col-span-2">
        <app-bus-map [routeBus]="bus()" [buses]="markers()" [follow]="onShift()" height="420px" />
        <app-bulletin-panel [buses]="bus() ? [bus()!] : []" [busFilter]="bus() ? [bus()!.id] : null" />
      </div>
    </main>
  `,
})
export class DriverDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WebsocketService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly bus = signal<Bus | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly onShift = signal(false);
  protected readonly busy = signal(false);
  protected readonly position = signal<LatLng | null>(null);
  protected readonly accuracy = signal<number | null>(null);
  protected readonly lastSentAt = signal<Date | null>(null);
  protected readonly sentCount = signal(0);
  protected readonly gpsError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly simulating = signal(false);

  protected readonly routePath = computed(() => {
    const b = this.bus();
    if (!b) return [];
    const decoded = decodePolyline(b.routePolyline);
    return decoded.length > 1 ? decoded : b.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
  });

  protected readonly markers = computed<BusMarker[]>(() => {
    const b = this.bus();
    const p = this.position() ?? b?.currentLocation;
    return b && p ? [{ id: b.id, busNumber: b.busNumber, lat: p.lat, lng: p.lng, isActive: this.onShift() }] : [];
  });

  private watchId: number | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private lastSent: { at: number; pos: LatLng } | null = null;
  private wakeLock: { release(): Promise<void> } | null = null;

  constructor() {
    this.ws.connect();
    this.ws
      .watch<{ error: string }>('/user/queue/errors')
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.serverError.set(e.error));
    this.destroyRef.onDestroy(() => this.stopSending());
  }

  ngOnInit(): void {
    this.api.driverBus().subscribe({
      next: (bus) => {
        this.bus.set(bus);
        this.onShift.set(bus.isActive);
        if (bus.currentLocation) this.position.set(bus.currentLocation);
        // Resume sharing after a page reload during a shift.
        if (bus.isActive) this.startGps();
      },
      error: (err) => this.loadError.set(errorMessage(err)),
    });
  }

  protected toggleShift(): void {
    this.serverError.set(null);
    this.busy.set(true);
    if (this.onShift()) {
      this.stopSending();
      this.api.endShift().subscribe({
        next: (bus) => this.afterShiftChange(bus),
        error: (err) => this.fail(err),
      });
      return;
    }
    this.currentPosition().then((pos) => {
      this.api.startShift(pos ?? undefined).subscribe({
        next: (bus) => {
          this.afterShiftChange(bus);
          this.startGps();
        },
        error: (err) => this.fail(err),
      });
    });
  }

  protected toggleSimulation(): void {
    if (this.simulating()) {
      this.stopSimulation();
      this.startGps();
      return;
    }
    this.stopGps();
    const points = densify(this.routePath(), 60);
    let i = 0;
    this.simulating.set(true);
    this.simTimer = setInterval(() => {
      if (i >= points.length) i = 0;
      this.onPosition(points[i++], null, true);
    }, 2000);
  }

  private afterShiftChange(bus: Bus): void {
    this.bus.set(bus);
    this.onShift.set(bus.isActive);
    this.busy.set(false);
  }

  private fail(err: unknown): void {
    this.serverError.set(errorMessage(err));
    this.busy.set(false);
  }

  private startGps(): void {
    if (!('geolocation' in navigator)) {
      this.gpsError.set('This browser has no GPS access. Use demo mode to test.');
      return;
    }
    if (this.watchId !== null) return;
    this.requestWakeLock();
    this.watchId = navigator.geolocation.watchPosition(
      (p) => {
        this.gpsError.set(null);
        this.onPosition({ lat: p.coords.latitude, lng: p.coords.longitude }, p.coords.accuracy, false);
      },
      (e) => this.gpsError.set(e.code === e.PERMISSION_DENIED ? 'Location permission was denied. Allow it in your browser settings.' : `GPS error: ${e.message}`),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
  }

  private stopGps(): void {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
  }

  private stopSimulation(): void {
    if (this.simTimer) clearInterval(this.simTimer);
    this.simTimer = null;
    this.simulating.set(false);
  }

  private stopSending(): void {
    this.stopGps();
    this.stopSimulation();
    void this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }

  private onPosition(pos: LatLng, accuracy: number | null, force: boolean): void {
    this.position.set(pos);
    this.accuracy.set(accuracy);
    const now = Date.now();
    const last = this.lastSent;
    const due = !last || now - last.at >= MIN_INTERVAL_MS || haversineMeters(last.pos, pos) >= MIN_DISTANCE_M;
    if (!force && !due) return;
    const sent = this.ws.publish(LOCATION_DESTINATION, { busId: this.bus()?.id, lat: pos.lat, lng: pos.lng });
    if (sent) {
      this.lastSent = { at: now, pos };
      this.lastSentAt.set(new Date(now));
      this.sentCount.update((n) => n + 1);
    } else {
      this.serverError.set("Offline: location will resume sending once reconnected.");
    }
  }

  private currentPosition(): Promise<LatLng | null> {
    if (!('geolocation' in navigator)) return Promise.resolve(null);
    return new Promise((resolve) =>
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000 },
      ),
    );
  }

  private requestWakeLock(): void {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock
      ?.request('screen')
      .then((lock) => (this.wakeLock = lock))
      .catch(() => {});
  }
}
