import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Role, User } from '../../core/models';
import { AdminStore } from './admin.store';

/** User management grouped by role, and parent-to-bus assignment. */
@Component({
  selector: 'app-users-panel',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card space-y-3 self-start">
        <h2 class="card-title">Add a user</h2>
        <label class="block"><span class="label">Name</span><input class="input" [(ngModel)]="form.name" /></label>
        <label class="block"><span class="label">Email</span><input class="input" type="email" [(ngModel)]="form.email" /></label>
        <label class="block"><span class="label">Temporary password</span><input class="input" type="password" [(ngModel)]="form.password" autocomplete="new-password" /></label>
        <label class="block">
          <span class="label">Role</span>
          <select class="input" [(ngModel)]="form.role">
            <option value="PARENT">Parent</option>
            <option value="DRIVER">Driver</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
        @if (error()) {
          <p class="text-sm text-red-600">{{ error() }}</p>
        }
        <button class="btn-primary w-full" [disabled]="busy()" (click)="create()">Add user</button>
      </section>

      <div class="space-y-4 lg:col-span-2">
        <section class="card overflow-x-auto">
          <h2 class="card-title mb-2">Parents ({{ store.users().PARENT.length }})</h2>
          <table class="table">
            <thead><tr><th>Name</th><th>Assigned buses</th><th></th></tr></thead>
            <tbody>
              @for (p of store.users().PARENT; track p.id) {
                <tr>
                  <td>
                    <p class="font-medium">{{ p.name }}</p>
                    <p class="text-xs text-slate-500">{{ p.email }}</p>
                  </td>
                  <td>
                    <div class="flex flex-wrap items-center gap-1">
                      @for (busId of p.assignedBusIds; track busId) {
                        <span class="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">
                          Bus {{ busNumber(busId) }}
                          <button class="text-sky-600 hover:text-red-600" (click)="unassign(p, busId)" aria-label="Unassign">✕</button>
                        </span>
                      }
                      <select class="rounded border border-slate-300 px-1 py-0.5 text-xs" [ngModel]="''" (ngModelChange)="assign(p, $event)">
                        <option value="">+ Assign bus…</option>
                        @for (b of store.buses(); track b.id) {
                          @if (!p.assignedBusIds.includes(b.id)) {
                            <option [value]="b.id">Bus {{ b.busNumber }}</option>
                          }
                        }
                      </select>
                    </div>
                  </td>
                  <td class="text-right"><button class="btn-ghost text-red-600" (click)="remove(p)">Delete</button></td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="text-slate-500">No parents yet.</td></tr>
              }
            </tbody>
          </table>
        </section>

        @for (group of otherGroups; track group.role) {
          <section class="card overflow-x-auto">
            <h2 class="card-title mb-2">{{ group.label }} ({{ store.users()[group.role].length }})</h2>
            <table class="table">
              <thead><tr><th>Name</th><th>Email</th>@if (group.role === 'DRIVER') {<th>Bus</th>}<th></th></tr></thead>
              <tbody>
                @for (u of store.users()[group.role]; track u.id) {
                  <tr>
                    <td class="font-medium">{{ u.name }}</td>
                    <td>{{ u.email }}</td>
                    @if (group.role === 'DRIVER') {
                      <td>{{ driverBus(u.id) || '—' }}</td>
                    }
                    <td class="text-right">
                      @if (u.id !== me()) {
                        <button class="btn-ghost text-red-600" (click)="remove(u)">Delete</button>
                      } @else {
                        <span class="text-xs text-slate-400">You</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="text-slate-500">None yet.</td></tr>
                }
              </tbody>
            </table>
          </section>
        }
      </div>
    </div>
  `,
})
export class UsersPanelComponent {
  protected readonly store = inject(AdminStore);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  protected readonly me = computed(() => this.auth.user()?.id);

  protected readonly otherGroups: { role: Role; label: string }[] = [
    { role: 'DRIVER', label: 'Drivers' },
    { role: 'ADMIN', label: 'Admins' },
  ];
  protected form = { name: '', email: '', password: '', role: 'PARENT' as Role };
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected busNumber(id: string): string {
    return this.store.buses().find((b) => b.id === id)?.busNumber ?? '?';
  }

  protected driverBus(driverId: string): string {
    const bus = this.store.buses().find((b) => b.driverId === driverId);
    return bus ? `Bus ${bus.busNumber}` : '';
  }

  protected create(): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.createUser(this.form).subscribe({
      next: () => {
        this.form = { name: '', email: '', password: '', role: this.form.role };
        this.busy.set(false);
        this.store.loadUsers();
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.busy.set(false);
      },
    });
  }

  protected assign(parent: User, busId: string): void {
    if (!busId) return;
    this.api.assignBus(parent.id, busId).subscribe({ next: () => this.store.loadUsers(), error: (e) => this.error.set(errorMessage(e)) });
  }

  protected unassign(parent: User, busId: string): void {
    this.api.unassignBus(parent.id, busId).subscribe({ next: () => this.store.loadUsers(), error: (e) => this.error.set(errorMessage(e)) });
  }

  protected remove(user: User): void {
    if (!confirm(`Delete ${user.name} (${user.email})?`)) return;
    this.api.deleteUser(user.id).subscribe({
      next: () => {
        this.store.loadUsers();
        this.store.loadBuses();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
