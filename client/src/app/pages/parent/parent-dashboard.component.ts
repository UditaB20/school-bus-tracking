import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription as RxSubscription } from 'rxjs';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BulletinStore } from '../../core/bulletin.store';
import { AlertMessage, Bus, BusLocationMessage, Subscription } from '../../core/models';
import { WebsocketService } from '../../core/websocket.service';
import { AppHeaderComponent } from '../../shared/app-header.component';
import { BulletinPanelComponent } from '../../shared/bulletin-panel.component';
import { BusMapComponent, BusMarker } from '../../shared/bus-map.component';

@Component({
  selector: 'app-parent-dashboard',
  imports: [AppHeaderComponent, BusMapComponent, BulletinPanelComponent, FormsModule, DatePipe],
  providers: [BulletinStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-header title="Parent" />

    <!-- Proximity alert toasts -->
    <div class="fixed top-20 right-4 z-50 w-80 space-y-2">
      @for (a of toasts(); track a.timestamp + a.stopId) {
        <div class="rounded-xl border border-emerald-300 bg-emerald-50 p-3 shadow-lg">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="font-semibold text-emerald-900">🔔 {{ a.message }}</p>
              @if (a.targetStopName) {
                <p class="text-sm text-emerald-800">Your stop, {{ a.targetStopName }}, is next.</p>
              }
            </div>
            <button class="text-emerald-700" (click)="dismiss(a)" aria-label="Dismiss">✕</button>
          </div>
        </div>
      }
    </div>

    <main class="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-3">
      <div class="space-y-4">
        <section class="card">
          <h2 class="card-title mb-3">My buses</h2>
          @if (!buses().length) {
            <p class="text-sm text-slate-500">You aren't following any bus yet. Your school can assign one, or add one below.</p>
          }
          <ul class="space-y-2">
            @for (b of buses(); track b.id) {
              <li
                class="cursor-pointer rounded-lg border p-3 transition"
                [class.border-sky-500]="selectedId() === b.id"
                [class.bg-sky-50]="selectedId() === b.id"
                [class.border-slate-200]="selectedId() !== b.id"
                (click)="selectedId.set(b.id)"
              >
                <div class="flex items-center justify-between">
                  <span class="font-semibold">Bus {{ b.busNumber }}</span>
                  <span class="flex items-center gap-1 text-xs" [class.text-emerald-700]="isLive(b.id)" [class.text-slate-500]="!isLive(b.id)">
                    <span class="h-2 w-2 rounded-full" [class.bg-emerald-500]="isLive(b.id)" [class.bg-slate-300]="!isLive(b.id)"></span>
                    {{ isLive(b.id) ? 'On the road' : 'Off shift' }}
                  </span>
                </div>
                <p class="text-xs text-slate-500">{{ b.source || '—' }} → {{ b.destination || '—' }}</p>
                <label class="mt-2 block" (click)="$event.stopPropagation()">
                  <span class="label">My stop (alert when the bus reaches the stop before it)</span>
                  <select class="input" [ngModel]="subFor(b.id)?.targetStopId ?? ''" (ngModelChange)="setTargetStop(b.id, $event)">
                    <option value="">No stop alerts</option>
                    @for (s of b.stops; track s.id; let i = $index) {
                      <option [value]="s.id" [disabled]="i === 0">{{ i + 1 }}. {{ s.name }}{{ i === 0 ? ' (first stop, no alert)' : '' }}</option>
                    }
                  </select>
                </label>
                @if (subFor(b.id); as sub) {
                  <div class="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{{ sub.alertStopName ? 'Alert at: ' + sub.alertStopName : '' }}</span>
                    @if (!isAssigned(b.id)) {
                      <button class="btn-ghost text-red-600" (click)="unsubscribe(sub); $event.stopPropagation()">Stop following</button>
                    }
                  </div>
                }
              </li>
            }
          </ul>
        </section>

        <section class="card">
          <h2 class="card-title mb-3">Follow another bus</h2>
          @if (!subscribable().length) {
            <p class="text-sm text-slate-500">No other buses available.</p>
          } @else {
            <div class="space-y-2">
              <select class="input" [(ngModel)]="newBusId">
                <option value="">Choose a bus…</option>
                @for (b of subscribable(); track b.id) {
                  <option [value]="b.id">Bus {{ b.busNumber }} · {{ b.source || '—' }} → {{ b.destination || '—' }}</option>
                }
              </select>
              @if (newBus(); as nb) {
                <select class="input" [(ngModel)]="newStopId">
                  <option value="">My stop (optional)</option>
                  @for (s of nb.stops; track s.id; let i = $index) {
                    <option [value]="s.id" [disabled]="i === 0">{{ i + 1 }}. {{ s.name }}</option>
                  }
                </select>
              }
              <button class="btn-primary w-full" [disabled]="!newBusId" (click)="follow()">Follow bus</button>
            </div>
          }
          @if (error()) {
            <p class="mt-2 text-sm text-red-600">{{ error() }}</p>
          }
        </section>

        <section class="card">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="card-title">Stop alerts</h2>
            @if (notificationState() === 'default') {
              <button class="btn-ghost" (click)="enableNotifications()">Enable notifications</button>
            }
          </div>
          @if (!alerts().length) {
            <p class="text-sm text-slate-500">You'll see an alert here when your bus reaches the stop before yours.</p>
          }
          <ul class="space-y-1 text-sm">
            @for (a of alerts(); track a.timestamp + a.stopId) {
              <li class="flex justify-between gap-2">
                <span>{{ a.message }}</span>
                <span class="shrink-0 text-xs text-slate-400">{{ a.timestamp | date: 'h:mm a' }}</span>
              </li>
            }
          </ul>
        </section>
      </div>

      <div class="space-y-4 lg:col-span-2">
        @if (selected(); as b) {
          <!-- Selected bus info header -->
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white shadow">
            <div class="flex items-center gap-3">
              <span class="rounded-lg bg-amber-400 px-2.5 py-1 text-lg font-bold text-slate-900">{{ b.busNumber }}</span>
              <div>
                <p class="text-base font-semibold">{{ b.source || 'Start' }} → {{ b.destination || 'End' }}</p>
                <p class="text-xs text-slate-300">
                  {{ b.stops.length }} stops
                  @if (subFor(b.id)?.targetStopName; as stop) {
                    · your stop: {{ stop }}
                  }
                </p>
              </div>
            </div>
            <div class="text-right text-xs">
              <p [class.text-emerald-300]="isLive(b.id)" [class.text-slate-400]="!isLive(b.id)" class="font-semibold">
                {{ isLive(b.id) ? '● Live' : '○ Off shift' }}
              </p>
              @if (live()[b.id]?.timestamp; as ts) {
                <p class="text-slate-400">Updated {{ ts | date: 'h:mm:ss a' }}</p>
              }
            </div>
          </div>
          @if (buses().length > 1) {
            <div class="flex flex-wrap gap-2">
              @for (other of buses(); track other.id) {
                <button
                  class="rounded-full border px-3 py-1 text-sm"
                  [class.bg-sky-600]="other.id === b.id"
                  [class.text-white]="other.id === b.id"
                  [class.border-sky-600]="other.id === b.id"
                  [class.border-slate-300]="other.id !== b.id"
                  (click)="selectedId.set(other.id)"
                >
                  Bus {{ other.busNumber }}
                </button>
              }
            </div>
          }
        }
        <app-bus-map [routeBus]="selected()" [buses]="selectedMarker()" [highlightStopId]="selectedTarget()" height="460px" />
        <app-bulletin-panel [buses]="buses()" [busFilter]="busIds()" />
      </div>
    </main>
  `,
})
export class ParentDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WebsocketService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly buses = signal<Bus[]>([]);
  protected readonly subscriptions = signal<Subscription[]>([]);
  protected readonly available = signal<Bus[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly live = signal<Record<string, BusLocationMessage>>({});
  protected readonly alerts = signal<AlertMessage[]>([]);
  protected readonly toasts = signal<AlertMessage[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notificationState = signal<NotificationPermission | 'unsupported'>(
    'Notification' in window ? Notification.permission : 'unsupported',
  );
  private readonly assignedIds = signal<string[]>(this.auth.user()?.assignedBusIds ?? []);
  protected newBusId = '';
  protected newStopId = '';

  protected readonly busIds = computed(() => this.buses().map((b) => b.id));
  protected readonly selected = computed(() => this.buses().find((b) => b.id === this.selectedId()) ?? null);
  protected readonly selectedTarget = computed(() => {
    const id = this.selectedId();
    return id ? (this.subFor(id)?.targetStopId ?? null) : null;
  });
  protected readonly subscribable = computed(() => {
    const visible = new Set(this.busIds());
    return this.available().filter((b) => !visible.has(b.id));
  });
  protected readonly selectedMarker = computed<BusMarker[]>(() => {
    const b = this.selected();
    if (!b) return [];
    const msg = this.live()[b.id];
    const lat = msg?.lat ?? b.currentLocation?.lat;
    const lng = msg?.lng ?? b.currentLocation?.lng;
    if (lat == null || lng == null) return [];
    return [{ id: b.id, busNumber: b.busNumber, lat, lng, isActive: msg?.isActive ?? b.isActive }];
  });

  private readonly busStreams = new Map<string, RxSubscription>();

  constructor() {
    this.ws.connect();
    const userId = this.auth.user()?.id;
    if (userId) {
      this.ws
        .watch<AlertMessage>(`/topic/user/${userId}/alerts`)
        .pipe(takeUntilDestroyed())
        .subscribe((a) => this.onAlert(a));
    }

    // Keep one live subscription per visible bus.
    effect(() => {
      const ids = new Set(this.busIds());
      for (const [id, sub] of this.busStreams) {
        if (!ids.has(id)) {
          sub.unsubscribe();
          this.busStreams.delete(id);
        }
      }
      for (const id of ids) {
        if (this.busStreams.has(id)) continue;
        this.busStreams.set(
          id,
          this.ws.watch<BusLocationMessage>(`/topic/bus/${id}`).subscribe((msg) =>
            this.live.update((m) => ({ ...m, [msg.busId]: msg })),
          ),
        );
      }
    });
    this.destroyRef.onDestroy(() => this.busStreams.forEach((s) => s.unsubscribe()));
  }

  ngOnInit(): void {
    this.reload();
    this.api.availableBuses().subscribe((list) => this.available.set(list));
  }

  protected newBus(): Bus | undefined {
    return this.available().find((b) => b.id === this.newBusId);
  }

  protected subFor(busId: string): Subscription | undefined {
    return this.subscriptions().find((s) => s.busId === busId);
  }

  protected isAssigned(busId: string): boolean {
    return this.assignedIds().includes(busId);
  }

  protected isLive(busId: string): boolean {
    const msg = this.live()[busId];
    return msg ? msg.isActive : (this.buses().find((b) => b.id === busId)?.isActive ?? false);
  }

  protected setTargetStop(busId: string, stopId: string): void {
    this.error.set(null);
    this.api.subscribe(busId, stopId || null).subscribe({
      next: (sub) => this.subscriptions.update((list) => [...list.filter((s) => s.busId !== busId), sub]),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected follow(): void {
    this.error.set(null);
    this.api.subscribe(this.newBusId, this.newStopId || null).subscribe({
      next: (sub) => {
        this.selectedId.set(sub.busId);
        this.newBusId = '';
        this.newStopId = '';
        this.reload();
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected unsubscribe(sub: Subscription): void {
    this.api.unsubscribe(sub.id).subscribe({
      next: () => {
        if (this.selectedId() === sub.busId) this.selectedId.set(null);
        this.reload();
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected dismiss(a: AlertMessage): void {
    this.toasts.update((list) => list.filter((t) => t !== a));
  }

  protected enableNotifications(): void {
    Notification.requestPermission().then((p) => this.notificationState.set(p));
  }

  private reload(): void {
    this.api.parentBuses().subscribe((list) => {
      this.buses.set(list);
      if (!this.selected() && list.length) this.selectedId.set(list[0].id);
    });
    this.api.subscriptions().subscribe((list) => this.subscriptions.set(list));
    this.api.me().subscribe((me) => this.assignedIds.set(me.assignedBusIds));
  }

  private onAlert(a: AlertMessage): void {
    this.alerts.update((list) => [a, ...list].slice(0, 20));
    this.toasts.update((list) => [a, ...list]);
    setTimeout(() => this.dismiss(a), 15000);
    if (this.notificationState() === 'granted') {
      new Notification('School bus alert', { body: a.message });
    }
  }
}
