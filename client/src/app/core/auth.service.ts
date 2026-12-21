import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, Role, User } from './models';

const STORAGE_KEY = 'bus-tracker.auth';

/** Holds the JWT and the signed-in user as signals, persisted in localStorage. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly state = signal<AuthResponse | null>(this.restore());

  readonly user = computed(() => this.state()?.user ?? null);
  readonly token = computed(() => this.state()?.token ?? null);
  readonly role = computed<Role | null>(() => this.state()?.user.role ?? null);
  readonly isLoggedIn = computed(() => this.state() !== null);

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(tap((res) => this.save(res)));
  }

  register(name: string, email: string, password: string, role: Role): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/register`, { name, email, password, role })
      .pipe(tap((res) => this.save(res)));
  }

  logout(): void {
    this.state.set(null);
    localStorage.removeItem(STORAGE_KEY);
    this.router.navigateByUrl('/login');
  }

  homeFor(role: Role | null): string {
    switch (role) {
      case 'ADMIN':
        return '/admin';
      case 'DRIVER':
        return '/driver';
      case 'PARENT':
        return '/parent';
      default:
        return '/login';
    }
  }

  private save(res: AuthResponse): void {
    this.state.set(res);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(res));
  }

  /** Restores the session unless the token is missing or expired. */
  private restore(): AuthResponse | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthResponse;
      const payload = JSON.parse(atob(parsed.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }
}
