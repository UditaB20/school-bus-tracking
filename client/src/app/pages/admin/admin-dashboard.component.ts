import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { BulletinStore } from '../../core/bulletin.store';
import { WebsocketService } from '../../core/websocket.service';
import { AppHeaderComponent } from '../../shared/app-header.component';
import { AdminStore } from './admin.store';
import { BulletinAdminComponent } from './bulletin-admin.component';
import { BusesPanelComponent } from './buses-panel.component';
import { LiveMapComponent } from './live-map.component';
import { RouteEditorComponent } from './route-editor.component';
import { UsersPanelComponent } from './users-panel.component';

type Tab = 'live' | 'routes' | 'buses' | 'users' | 'bulletin';

/** Admin command center: God View, route editor, buses, users and assignments, bulletin. */
@Component({
  selector: 'app-admin-dashboard',
  imports: [AppHeaderComponent, LiveMapComponent, RouteEditorComponent, BusesPanelComponent, UsersPanelComponent, BulletinAdminComponent],
  providers: [AdminStore, BulletinStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-header title="Admin Command Center" />
    <nav class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
        @for (t of tabs; track t.id) {
          <button
            class="border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap"
            [class.border-sky-600]="tab() === t.id"
            [class.text-sky-700]="tab() === t.id"
            [class.border-transparent]="tab() !== t.id"
            [class.text-slate-600]="tab() !== t.id"
            (click)="tab.set(t.id)"
          >
            {{ t.label }}
          </button>
        }
      </div>
    </nav>
    <main class="mx-auto max-w-7xl p-4">
      @switch (tab()) {
        @case ('live') { <app-live-map /> }
        @case ('routes') { <app-route-editor /> }
        @case ('buses') { <app-buses-panel /> }
        @case ('users') { <app-users-panel /> }
        @case ('bulletin') { <app-bulletin-admin /> }
      }
    </main>
  `,
})
export class AdminDashboardComponent {
  protected readonly tab = signal<Tab>('live');
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'live', label: 'Live map' },
    { id: 'routes', label: 'Routes & stops' },
    { id: 'buses', label: 'Buses' },
    { id: 'users', label: 'Users & assignments' },
    { id: 'bulletin', label: 'Live updates' },
  ];

  constructor() {
    inject(WebsocketService).connect();
  }
}
