import { inject, Injectable, signal } from '@angular/core';
import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

interface Registration {
  destination: string;
  handler: (msg: IMessage) => void;
  stomp?: StompSubscription;
}

/**
 * The app's single STOMP connection (SockJS transport). Sends the JWT in the CONNECT frame,
 * reconnects automatically, and re-subscribes every active watch() after a reconnect.
 */
@Injectable({ providedIn: 'root' })
export class WebsocketService {
  private readonly auth = inject(AuthService);
  private client: Client | null = null;
  private readonly registrations = new Set<Registration>();

  /** True while the STOMP session is up. */
  readonly connected = signal(false);
  /** Last error from the server, e.g. a rejected location update. */
  readonly lastError = signal<string | null>(null);

  connect(): void {
    if (this.client) return;
    const client = new Client({
      webSocketFactory: () => new SockJS(environment.wsUrl),
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => {},
      beforeConnect: async (c) => {
        const token = this.auth.token();
        if (!token) {
          await c.deactivate();
          return;
        }
        c.connectHeaders = { Authorization: `Bearer ${token}` };
      },
      onConnect: () => {
        this.connected.set(true);
        for (const reg of this.registrations) this.attach(reg);
      },
      onWebSocketClose: () => {
        this.connected.set(false);
        for (const reg of this.registrations) reg.stomp = undefined;
      },
      onStompError: (frame) => {
        const message = frame.headers['message'] ?? 'WebSocket error';
        this.lastError.set(message);
        if (/token/i.test(message)) this.auth.logout();
      },
    });
    this.client = client;
    client.activate();
  }

  disconnect(): void {
    const client = this.client;
    this.client = null;
    this.registrations.clear();
    this.connected.set(false);
    void client?.deactivate();
  }

  /**
   * Subscribes to a STOMP destination. The subscription lives as long as the Observable is
   * subscribed, and survives reconnects.
   */
  watch<T>(destination: string): Observable<T> {
    return new Observable<T>((observer) => {
      this.connect();
      const reg: Registration = {
        destination,
        handler: (msg) => {
          try {
            observer.next(JSON.parse(msg.body) as T);
          } catch {
            // ignore malformed frames
          }
        },
      };
      this.registrations.add(reg);
      if (this.client?.connected) this.attach(reg);
      return () => {
        this.registrations.delete(reg);
        if (this.client?.connected) reg.stomp?.unsubscribe();
      };
    });
  }

  /** Sends a frame to an application destination such as /app/bus.updateLocation. Returns false if offline. */
  publish(destination: string, body: unknown): boolean {
    if (!this.client?.connected) return false;
    this.client.publish({ destination, body: JSON.stringify(body) });
    return true;
  }

  private attach(reg: Registration): void {
    if (!this.client?.connected) return;
    reg.stomp = this.client.subscribe(reg.destination, reg.handler);
  }
}
