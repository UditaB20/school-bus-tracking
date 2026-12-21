import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { BusLocationMessage } from '../../core/models';
import { WebsocketService } from '../../core/websocket.service';
import { BulletinPanelComponent } from '../../shared/bulletin-panel.component';
import { BusMapComponent, BusMarker } from '../../shared/bus-map.component';
import { AdminStore } from './admin.store';

/** "God View": every active bus live, or one selected bus with its route. */
@Component({
  selector: 'app-live-map',
  imports: [BusMapComponent, BulletinPanelComponent, FormsModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-4">
      <aside class="space-y-4 lg:col-span-1">
        <section class="card">
          <h2 class="card-title mb-2">Fleet</h2>
          <p class="mb-3 text-sm text-slate-600">
            <span class="font-semibold text-emerald-700">{{ activeCount() }}</span> of {{ store.buses().length }} buses on the road
          </p>
          <label class="mb-3 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" [ngModel]="showInactive()" (ngModelChange)="showInactive.set($event)" /> Show off-shift buses
          </label>
          <ul class="space-y-1">
            <li>
              <button class="w-full rounded-md px-2 py-1.5 text-left text-sm" [class.bg-sky-100]="!selectedId()" (click)="selectedId.set(null)">
                All buses
              </button>
            </li>
            @for (b of store.buses(); track b.id) {
              <li>
                <button
                  class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50"
                  [class.bg-sky-100]="selectedId() === b.id"
                  (click)="selectedId.set(b.id)"
                >
                  <span>
                    <span class="font-medium">Bus {{ b.busNumber }}</span>
                    <span class="block text-xs text-slate-500">{{ store.driverName(b.driverId) || 'No driver' }}</span>
                  </span>
                  <span class="text-right text-xs">
                    <span [class.text-emerald-700]="isActive(b.id)" [class.text-slate-400]="!isActive(b.id)">{{ isActive(b.id) ? '● Live' : '○ Off' }}</span>
                    @if (live()[b.id]?.timestamp; as ts) {
                      <span class="block text-slate-400">{{ ts | date: 'h:mm:ss a' }}</span>
                    }
                  </span>
                </button>
              </li>
            }
          </ul>
        </section>
      </aside>
      <div class="space-y-4 lg:col-span-3">
        @if (selected(); as b) {
          <div class="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
            <div>
              <span class="mr-2 rounded bg-amber-400 px-2 py-0.5 font-bold text-slate-900">{{ b.busNumber }}</span>
              <span class="font-semibold">{{ b.source || 'Start' }} → {{ b.destination || 'End' }}</span>
            </div>
            <button class="text-sm text-slate-300 hover:text-white" (click)="selectedId.set(null)">Show all</button>
          </div>
        }
        <app-bus-map [routeBus]="selected()" [buses]="markers()" (busSelected)="selectedId.set($event)" height="560px" />
        <app-bulletin-panel [buses]="store.buses()" />
      </div>
    </div>
  `,
})
export class LiveMapComponent {
  protected readonly store = inject(AdminStore);
  private readonly ws = inject(WebsocketService);

  protected readonly selectedId = signal<string | null>(null);
  protected readonly live = signal<Record<string, BusLocationMessage>>({});
  protected readonly showInactive = signal(false);

  protected readonly selected = computed(() => this.store.buses().find((b) => b.id === this.selectedId()) ?? null);

  protected readonly allMarkers = computed<BusMarker[]>(() =>
    this.store.buses().flatMap((b) => {
      const msg = this.live()[b.id];
      const lat = msg?.lat ?? b.currentLocation?.lat;
      const lng = msg?.lng ?? b.currentLocation?.lng;
      if (lat == null || lng == null) return [];
      return [{ id: b.id, busNumber: b.busNumber, lat, lng, isActive: msg?.isActive ?? b.isActive }];
    }),
  );

  protected readonly markers = computed(() => {
    const id = this.selectedId();
    if (id) return this.allMarkers().filter((m) => m.id === id);
    return this.showInactive() ? this.allMarkers() : this.allMarkers().filter((m) => m.isActive);
  });

  protected readonly activeCount = computed(() => this.store.buses().filter((b) => this.isActive(b.id)).length);

  constructor() {
    this.ws
      .watch<BusLocationMessage>('/topic/admin/all-buses')
      .pipe(takeUntilDestroyed())
      .subscribe((msg) => this.live.update((m) => ({ ...m, [msg.busId]: msg })));
  }

  protected isActive(busId: string): boolean {
    const msg = this.live()[busId];
    return msg ? msg.isActive : (this.store.buses().find((b) => b.id === busId)?.isActive ?? false);
  }
}
