import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { BulletinStore } from '../core/bulletin.store';
import { BulletinType, BulletinUpdate, Bus } from '../core/models';

export const BULLETIN_TYPES: { value: BulletinType; label: string }[] = [
  { value: 'GENERAL', label: 'General' },
  { value: 'ARRIVAL', label: 'Arrival' },
  { value: 'DEPARTURE', label: 'Departure' },
  { value: 'DELAY', label: 'Delay' },
  { value: 'SCHEDULE_CHANGE', label: 'Schedule change' },
];

const BADGE: Record<BulletinType, string> = {
  GENERAL: 'bg-slate-100 text-slate-700',
  ARRIVAL: 'bg-emerald-100 text-emerald-800',
  DEPARTURE: 'bg-sky-100 text-sky-800',
  DELAY: 'bg-red-100 text-red-800',
  SCHEDULE_CHANGE: 'bg-amber-100 text-amber-800',
};

/** Live announcements feed. Admins get edit/delete buttons via `editable`. */
@Component({
  selector: 'app-bulletin-panel',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="card-title">Live updates</h2>
        <span class="text-xs text-slate-500">{{ visible().length }} posted</span>
      </div>
      @if (!visible().length) {
        <p class="text-sm text-slate-500">No announcements yet.</p>
      }
      <ul class="space-y-2" [class.max-h-96]="compact()" [class.overflow-y-auto]="compact()">
        @for (u of visible(); track u.id) {
          <li
            class="rounded-lg border p-3 transition-colors"
            [class.border-amber-400]="store.freshId() === u.id"
            [class.bg-amber-50]="store.freshId() === u.id"
            [class.border-slate-200]="store.freshId() !== u.id"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase {{ badge(u.type) }}">
                    {{ label(u.type) }}
                  </span>
                  @if (u.busId) {
                    <span class="text-xs font-medium text-slate-600">Bus {{ busNumber(u.busId) }}</span>
                  }
                  @if (u.title) {
                    <span class="font-semibold text-slate-900">{{ u.title }}</span>
                  }
                </div>
                <p class="mt-1 text-sm whitespace-pre-line text-slate-700">{{ u.message }}</p>
                <p class="mt-1 text-xs text-slate-400">
                  {{ u.createdAt | date: 'MMM d, h:mm a' }}
                  @if (u.updatedAt && u.updatedAt !== u.createdAt) {
                    · edited {{ u.updatedAt | date: 'h:mm a' }}
                  }
                </p>
              </div>
              @if (editable()) {
                <div class="flex shrink-0 gap-1">
                  <button class="btn-ghost" (click)="edit.emit(u)">Edit</button>
                  <button class="btn-ghost text-red-600" (click)="remove.emit(u)">Delete</button>
                </div>
              }
            </div>
          </li>
        }
      </ul>
    </section>
  `,
})
export class BulletinPanelComponent {
  protected readonly store = inject(BulletinStore);
  readonly editable = input(false);
  readonly compact = input(true);
  readonly buses = input<Bus[]>([]);
  /** If set, only general updates and updates about these buses are shown. */
  readonly busFilter = input<string[] | null>(null);
  readonly edit = output<BulletinUpdate>();
  readonly remove = output<BulletinUpdate>();

  protected readonly visible = computed(() => {
    const filter = this.busFilter();
    const all = this.store.updates();
    return filter ? all.filter((u) => !u.busId || filter.includes(u.busId)) : all;
  });

  protected label(t: BulletinType): string {
    return BULLETIN_TYPES.find((x) => x.value === t)?.label ?? t;
  }
  protected badge(t: BulletinType): string {
    return BADGE[t] ?? BADGE.GENERAL;
  }
  protected busNumber(id: string): string {
    return this.buses().find((b) => b.id === id)?.busNumber ?? '';
  }
}
