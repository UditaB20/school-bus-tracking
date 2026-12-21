import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BulletinType,
  BulletinUpdate,
  Bus,
  Role,
  Stop,
  Subscription,
  User,
  UsersByRole,
} from './models';

export interface BusInput {
  busNumber: string;
  driverId?: string | null;
  source?: string | null;
  destination?: string | null;
}

export interface BulletinInput {
  title?: string | null;
  message: string;
  type: BulletinType;
  busId?: string | null;
}

/** Thin typed wrapper over the Spring Boot REST API. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  // Admin
  users(): Observable<UsersByRole> {
    return this.http.get<UsersByRole>(`${this.base}/admin/users`);
  }
  createUser(body: { name: string; email: string; password: string; role: Role }): Observable<User> {
    return this.http.post<User>(`${this.base}/admin/users`, body);
  }
  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/users/${id}`);
  }
  adminBuses(): Observable<Bus[]> {
    return this.http.get<Bus[]>(`${this.base}/admin/buses`);
  }
  createBus(body: BusInput): Observable<Bus> {
    return this.http.post<Bus>(`${this.base}/admin/buses`, body);
  }
  updateBus(id: string, body: BusInput): Observable<Bus> {
    return this.http.put<Bus>(`${this.base}/admin/buses/${id}`, body);
  }
  deleteBus(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/buses/${id}`);
  }
  saveRoute(
    id: string,
    body: { stops: Stop[]; routePolyline: string | null; source?: string | null; destination?: string | null },
  ): Observable<Bus> {
    return this.http.put<Bus>(`${this.base}/admin/buses/${id}/route`, body);
  }
  assignBus(parentId: string, busId: string): Observable<User> {
    return this.http.post<User>(`${this.base}/admin/assign-bus`, { parentId, busId });
  }
  unassignBus(parentId: string, busId: string): Observable<User> {
    return this.http.post<User>(`${this.base}/admin/unassign-bus`, { parentId, busId });
  }
  createUpdate(body: BulletinInput): Observable<BulletinUpdate> {
    return this.http.post<BulletinUpdate>(`${this.base}/admin/updates`, body);
  }
  editUpdate(id: string, body: BulletinInput): Observable<BulletinUpdate> {
    return this.http.put<BulletinUpdate>(`${this.base}/admin/updates/${id}`, body);
  }
  deleteUpdate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/updates/${id}`);
  }

  // Everyone
  me(): Observable<User> {
    return this.http.get<User>(`${this.base}/auth/me`);
  }
  updates(): Observable<BulletinUpdate[]> {
    return this.http.get<BulletinUpdate[]>(`${this.base}/updates`);
  }
  bus(id: string): Observable<Bus> {
    return this.http.get<Bus>(`${this.base}/buses/${id}`);
  }

  // Driver
  driverBus(): Observable<Bus> {
    return this.http.get<Bus>(`${this.base}/driver/bus`);
  }
  startShift(position?: { lat: number; lng: number }): Observable<Bus> {
    return this.http.post<Bus>(`${this.base}/driver/shift/start`, position ?? {});
  }
  endShift(): Observable<Bus> {
    return this.http.post<Bus>(`${this.base}/driver/shift/end`, {});
  }

  // Parent
  parentBuses(): Observable<Bus[]> {
    return this.http.get<Bus[]>(`${this.base}/parent/buses`);
  }
  availableBuses(): Observable<Bus[]> {
    return this.http.get<Bus[]>(`${this.base}/parent/buses/available`);
  }
  subscriptions(): Observable<Subscription[]> {
    return this.http.get<Subscription[]>(`${this.base}/parent/subscriptions`);
  }
  subscribe(busId: string, targetStopId: string | null): Observable<Subscription> {
    return this.http.post<Subscription>(`${this.base}/parent/subscriptions`, { busId, targetStopId });
  }
  unsubscribe(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/parent/subscriptions/${id}`);
  }
}

/** Turns an HTTP error into a short message for the UI. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { message?: string; fieldErrors?: Record<string, string> } | null;
    if (body?.fieldErrors) {
      return Object.entries(body.fieldErrors)
        .map(([f, m]) => `${f}: ${m}`)
        .join(', ');
    }
    if (body?.message) return body.message;
    if (err.status === 0) return 'Cannot reach the server';
    return `Request failed (${err.status})`;
  }
  return 'Something went wrong';
}
