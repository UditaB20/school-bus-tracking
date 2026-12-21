import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AuthService } from '../core/auth.service';
import { WebsocketService } from '../core/websocket.service';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <div class="flex items-center gap-3">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400 text-lg">🚌</div>
          <div>
            <h1 class="text-base leading-tight font-semibold text-slate-900">{{ title() }}</h1>
            <p class="text-xs text-slate-500">School Bus Tracker</p>
          </div>
        </div>
        <div class="flex items-center gap-4">
          <span class="flex items-center gap-1.5 text-xs" [class.text-emerald-700]="ws.connected()" [class.text-slate-500]="!ws.connected()">
            <span class="h-2 w-2 rounded-full" [class.bg-emerald-500]="ws.connected()" [class.bg-slate-400]="!ws.connected()"></span>
            {{ ws.connected() ? 'Live' : 'Connecting…' }}
          </span>
          <div class="hidden text-right sm:block">
            <p class="text-sm font-medium text-slate-800">{{ auth.user()?.name }}</p>
            <p class="text-xs text-slate-500">{{ auth.user()?.email }}</p>
          </div>
          <button class="btn-secondary" (click)="logout()">Sign out</button>
        </div>
      </div>
    </header>
  `,
})
export class AppHeaderComponent {
  protected readonly auth = inject(AuthService);
  protected readonly ws = inject(WebsocketService);
  readonly title = input.required<string>();

  protected logout(): void {
    this.ws.disconnect();
    this.auth.logout();
  }
}
