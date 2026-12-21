import { inject, Injectable, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { Bus, UsersByRole } from '../../core/models';

/** Users and buses shared by the admin dashboard's tabs. */
@Injectable()
export class AdminStore {
  private readonly api = inject(ApiService);

  readonly users = signal<UsersByRole>({ ADMIN: [], DRIVER: [], PARENT: [] });
  readonly buses = signal<Bus[]>([]);

  constructor() {
    this.loadUsers();
    this.loadBuses();
  }

  loadUsers(): void {
    this.api.users().subscribe((u) => this.users.set(u));
  }

  loadBuses(): void {
    this.api.adminBuses().subscribe((b) => this.buses.set([...b].sort((x, y) => x.busNumber.localeCompare(y.busNumber, undefined, { numeric: true }))));
  }

  upsertBus(bus: Bus): void {
    this.buses.update((list) => {
      const i = list.findIndex((b) => b.id === bus.id);
      if (i === -1) return [...list, bus].sort((x, y) => x.busNumber.localeCompare(y.busNumber, undefined, { numeric: true }));
      const copy = [...list];
      copy[i] = bus;
      return copy;
    });
  }

  driverName(id: string | null | undefined): string {
    if (!id) return '';
    return this.users().DRIVER.find((d) => d.id === id)?.name ?? 'Unknown driver';
  }
}
