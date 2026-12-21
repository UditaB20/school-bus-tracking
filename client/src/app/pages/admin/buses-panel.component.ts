import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, BusInput, errorMessage } from '../../core/api.service';
import { Bus } from '../../core/models';
import { AdminStore } from './admin.store';

/** Provision buses and assign drivers. */
@Component({
  selector: 'app-buses-panel',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card space-y-3">
        <h2 class="card-title">{{ editingId() ? 'Edit bus' : 'Add a bus' }}</h2>
        <label class="block"><span class="label">Bus number</span><input class="input" [(ngModel)]="form.busNumber" placeholder="e.g. 12" /></label>
        <label class="block">
          <span class="label">Driver</span>
          <select class="input" [(ngModel)]="form.driverId">
            <option [ngValue]="null">No driver yet</option>
            @for (d of availableDrivers(); track d.id) {
              <option [ngValue]="d.id">{{ d.name }} ({{ d.email }})</option>
            }
          </select>
        </label>
        <label class="block"><span class="label">Source</span><input class="input" [(ngModel)]="form.source" placeholder="e.g. Central Depot" /></label>
        <label class="block"><span class="label">Destination</span><input class="input" [(ngModel)]="form.destination" placeholder="e.g. Greenwood School" /></label>
        @if (error()) {
          <p class="text-sm text-red-600">{{ error() }}</p>
        }
        <div class="flex gap-2">
          <button class="btn-primary flex-1" [disabled]="!form.busNumber.trim() || busy()" (click)="submit()">{{ editingId() ? 'Save changes' : 'Add bus' }}</button>
          @if (editingId()) {
            <button class="btn-secondary" (click)="reset()">Cancel</button>
          }
        </div>
      </section>

      <section class="card overflow-x-auto lg:col-span-2">
        <h2 class="card-title mb-2">Buses ({{ store.buses().length }})</h2>
        <table class="table">
          <thead><tr><th>Bus</th><th>Driver</th><th>Route</th><th>Stops</th><th>Status</th><th></th></tr></thead>
          <tbody>
            @for (b of store.buses(); track b.id) {
              <tr>
                <td class="font-semibold">{{ b.busNumber }}</td>
                <td>{{ store.driverName(b.driverId) || '—' }}</td>
                <td>{{ b.source || '—' }} → {{ b.destination || '—' }}</td>
                <td>{{ b.stops.length }}</td>
                <td><span [class.text-emerald-700]="b.isActive" [class.text-slate-400]="!b.isActive">{{ b.isActive ? 'On shift' : 'Off' }}</span></td>
                <td class="text-right whitespace-nowrap">
                  <button class="btn-ghost" (click)="edit(b)">Edit</button>
                  <button class="btn-ghost text-red-600" (click)="remove(b)">Delete</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="text-slate-500">No buses yet.</td></tr>
            }
          </tbody>
        </table>
      </section>
    </div>
  `,
})
export class BusesPanelComponent {
  protected readonly store = inject(AdminStore);
  private readonly api = inject(ApiService);

  protected form: BusInput = this.blank();
  protected readonly editingId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Drivers with no bus, plus the current driver of the bus being edited. */
  protected readonly availableDrivers = computed(() => {
    const taken = new Set(this.store.buses().filter((b) => b.id !== this.editingId()).map((b) => b.driverId));
    return this.store.users().DRIVER.filter((d) => !taken.has(d.id));
  });

  protected submit(): void {
    this.busy.set(true);
    this.error.set(null);
    const id = this.editingId();
    const req = id ? this.api.updateBus(id, this.form) : this.api.createBus(this.form);
    req.subscribe({
      next: (bus) => {
        this.store.upsertBus(bus);
        this.reset();
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.busy.set(false);
      },
    });
  }

  protected edit(b: Bus): void {
    this.editingId.set(b.id);
    this.form = { busNumber: b.busNumber, driverId: b.driverId ?? null, source: b.source ?? '', destination: b.destination ?? '' };
    this.error.set(null);
  }

  protected remove(b: Bus): void {
    if (!confirm(`Delete bus ${b.busNumber}? Parents will stop following it.`)) return;
    this.api.deleteBus(b.id).subscribe({
      next: () => {
        this.store.loadBuses();
        this.store.loadUsers();
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected reset(): void {
    this.form = this.blank();
    this.editingId.set(null);
    this.busy.set(false);
  }

  private blank(): BusInput {
    return { busNumber: '', driverId: null, source: '', destination: '' };
  }
}
