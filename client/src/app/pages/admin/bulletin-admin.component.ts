import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, BulletinInput, errorMessage } from '../../core/api.service';
import { BulletinUpdate } from '../../core/models';
import { BULLETIN_TYPES, BulletinPanelComponent } from '../../shared/bulletin-panel.component';
import { AdminStore } from './admin.store';

/** Post, edit and delete announcements. Every change is broadcast live to all dashboards. */
@Component({
  selector: 'app-bulletin-admin',
  imports: [FormsModule, BulletinPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card space-y-3 self-start">
        <h2 class="card-title">{{ editingId() ? 'Edit update' : 'Post an update' }}</h2>
        <label class="block">
          <span class="label">Type</span>
          <select class="input" [(ngModel)]="form.type">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </label>
        <label class="block">
          <span class="label">About</span>
          <select class="input" [(ngModel)]="form.busId">
            <option [ngValue]="null">All buses</option>
            @for (b of store.buses(); track b.id) {
              <option [ngValue]="b.id">Bus {{ b.busNumber }}</option>
            }
          </select>
        </label>
        <label class="block"><span class="label">Title (optional)</span><input class="input" [(ngModel)]="form.title" maxlength="120" /></label>
        <label class="block">
          <span class="label">Message</span>
          <textarea class="input" rows="4" [(ngModel)]="form.message" maxlength="1000" placeholder="e.g. Bus 12 is running 15 minutes late due to traffic."></textarea>
        </label>
        @if (error()) {
          <p class="text-sm text-red-600">{{ error() }}</p>
        }
        <div class="flex gap-2">
          <button class="btn-primary flex-1" [disabled]="!form.message.trim() || busy()" (click)="submit()">{{ editingId() ? 'Save' : 'Post now' }}</button>
          @if (editingId()) {
            <button class="btn-secondary" (click)="reset()">Cancel</button>
          }
        </div>
      </section>
      <div class="lg:col-span-2">
        <app-bulletin-panel [editable]="true" [compact]="false" [buses]="store.buses()" (edit)="edit($event)" (remove)="remove($event)" />
      </div>
    </div>
  `,
})
export class BulletinAdminComponent {
  protected readonly store = inject(AdminStore);
  private readonly api = inject(ApiService);
  protected readonly types = BULLETIN_TYPES;

  protected form: BulletinInput = this.blank();
  protected readonly editingId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    this.busy.set(true);
    this.error.set(null);
    const id = this.editingId();
    // The list updates itself from the /topic/updates broadcast.
    (id ? this.api.editUpdate(id, this.form) : this.api.createUpdate(this.form)).subscribe({
      next: () => this.reset(),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.busy.set(false);
      },
    });
  }

  protected edit(u: BulletinUpdate): void {
    this.editingId.set(u.id);
    this.form = { title: u.title ?? '', message: u.message, type: u.type, busId: u.busId ?? null };
  }

  protected remove(u: BulletinUpdate): void {
    if (!confirm('Delete this update for everyone?')) return;
    this.api.deleteUpdate(u.id).subscribe({ error: (err) => this.error.set(errorMessage(err)) });
  }

  protected reset(): void {
    this.form = this.blank();
    this.editingId.set(null);
    this.busy.set(false);
  }

  private blank(): BulletinInput {
    return { title: '', message: '', type: 'GENERAL', busId: null };
  }
}
