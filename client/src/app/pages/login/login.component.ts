import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { AuthResponse, Role } from '../../core/models';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center justify-center bg-gradient-to-br from-amber-50 to-sky-50 px-4">
      <div class="w-full max-w-md">
        <div class="mb-6 text-center">
          <div class="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-3xl shadow">🚌</div>
          <h1 class="text-2xl font-bold text-slate-900">School Bus Tracker</h1>
          <p class="text-sm text-slate-500">Live bus locations, routes and alerts</p>
        </div>
        <form class="card space-y-4" (ngSubmit)="submit()">
          <div class="grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
            <button type="button" class="rounded-md py-1.5" [class.bg-white]="mode() === 'login'" [class.shadow]="mode() === 'login'" (click)="mode.set('login')">Sign in</button>
            <button type="button" class="rounded-md py-1.5" [class.bg-white]="mode() === 'register'" [class.shadow]="mode() === 'register'" (click)="mode.set('register')">Create account</button>
          </div>
          @if (mode() === 'register') {
            <label class="block">
              <span class="label">Full name</span>
              <input class="input" name="name" [(ngModel)]="name" required autocomplete="name" />
            </label>
            <label class="block">
              <span class="label">I am a</span>
              <select class="input" name="role" [(ngModel)]="role">
                <option value="PARENT">Parent</option>
                <option value="DRIVER">Driver</option>
              </select>
            </label>
          }
          <label class="block">
            <span class="label">Email</span>
            <input class="input" type="email" name="email" [(ngModel)]="email" required autocomplete="email" />
          </label>
          <label class="block">
            <span class="label">Password</span>
            <input class="input" type="password" name="password" [(ngModel)]="password" required minlength="6"
              [autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" />
          </label>
          @if (error()) {
            <p class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{{ error() }}</p>
          }
          <button class="btn-primary w-full" type="submit" [disabled]="busy()">
            {{ busy() ? 'Please wait…' : mode() === 'login' ? 'Sign in' : 'Create account' }}
          </button>
          @if (mode() === 'register') {
            <p class="text-xs text-slate-500">Admin accounts are created by an existing administrator.</p>
          }
        </form>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected name = '';
  protected email = '';
  protected password = '';
  protected role: Role = 'PARENT';

  protected submit(): void {
    this.error.set(null);
    this.busy.set(true);
    const request =
      this.mode() === 'login'
        ? this.auth.login(this.email, this.password)
        : this.auth.register(this.name, this.email, this.password, this.role);
    request.subscribe({
      next: (res: AuthResponse) => this.router.navigateByUrl(this.auth.homeFor(res.user.role)),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.busy.set(false);
      },
    });
  }
}
