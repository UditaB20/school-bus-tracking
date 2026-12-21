import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from './api.service';
import { BulletinEvent, BulletinUpdate } from './models';
import { WebsocketService } from './websocket.service';

/**
 * Live announcements list shared by all dashboards: loads GET /api/updates, then applies
 * CREATED / UPDATED / DELETED events from /topic/updates.
 */
@Injectable()
export class BulletinStore {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WebsocketService);

  readonly updates = signal<BulletinUpdate[]>([]);
  /** Id of the most recent update that arrived live, for a brief highlight. */
  readonly freshId = signal<string | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.api.updates().pipe(takeUntilDestroyed(destroyRef)).subscribe((list) => this.updates.set(list));
    this.ws
      .watch<BulletinEvent>('/topic/updates')
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((event) => this.apply(event));
  }

  private apply({ action, update }: BulletinEvent): void {
    this.updates.update((list) => {
      const rest = list.filter((u) => u.id !== update.id);
      if (action === 'DELETED') return rest;
      return [update, ...rest].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    });
    if (action !== 'DELETED') {
      this.freshId.set(update.id);
      setTimeout(() => this.freshId() === update.id && this.freshId.set(null), 4000);
    }
  }
}
