# School Bus Tracker (Spring Boot + Angular)

Real-time, role-based school bus tracking. Drivers stream GPS over STOMP. Parents see their buses move along road-snapped routes and get an alert when the bus reaches the stop before theirs. Admins manage users, buses, routes and announcements, and watch the whole fleet on one map.

| Part | Stack | Port |
|---|---|---|
| `server/` | Java 21, Spring Boot 4.2, Spring Security (JWT, `@PreAuthorize`), Spring WebSocket (STOMP + SockJS), Spring Data MongoDB, Jakarta Validation, Lombok | 8080 |
| `client/` | Angular 22 (standalone components, signals, zoneless), Tailwind CSS 4, `@angular/google-maps`, `@stomp/stompjs` + `sockjs-client` | 4200 |
| `e2e/` | Node smoke tests (API + STOMP, and a Playwright UI run) | – |

## Quick start

Prerequisites: JDK 21, Node 22.22+ (or 24.15+), a MongoDB Atlas cluster (or local MongoDB), and a Google Maps browser key with **Maps JavaScript API** and **Directions API** enabled.

```bash
# 1. Server
cd server
export MONGODB_URI='mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/bustracking'
export JWT_SECRET="$(openssl rand -base64 48)"
export ADMIN_EMAIL=admin@school.test ADMIN_PASSWORD='choose-a-password'
./mvnw spring-boot:run

# 2. Client (new terminal)
cd client
# put your key in src/environments/environment.ts (googleMapsApiKey)
npm install
npm start          # http://localhost:4200, proxies /api and /ws to :8080
```

Then sign in as the admin and:
1. **Users & assignments**: add a driver and a parent (or let them self-register on the login page).
2. **Buses**: add a bus, pick its driver, set source and destination.
3. **Routes & stops**: pick the bus, click the map to drop stops, name them, set times, **Snap to roads**, **Save route**.
4. **Users & assignments**: assign the bus to the parent.
5. Sign in as the driver (phone or laptop) and press **Start Shift**. The browser asks for location access. With no real movement, tick **Demo mode: simulate driving the route**.
6. Sign in as the parent, choose **My stop**, and watch the bus move. An alert pops up when the bus is within 200 m of the stop before yours.

## Configuration (server)

All secrets come from environment variables (see `server/.env.example`). Nothing secret is committed.

| Variable | Default | Purpose |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/bustracking` | MongoDB Atlas connection string |
| `JWT_SECRET` | random per start (warns) | HS256 key, 32+ bytes. Set it, or everyone is signed out on restart |
| `JWT_EXPIRATION_MINUTES` | `720` | Token lifetime |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | empty | First admin, created on startup only if no admin exists |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` | Comma-separated origins for REST and `/ws` |
| `GEOFENCE_RADIUS_METERS` | `200` | Distance at which a bus counts as having reached a stop |
| `PARENTS_CAN_SUBSCRIBE_ANY_BUS` | `true` | `false` limits parent subscriptions to buses an admin assigned |

Client settings live in `client/src/environments/environment.ts` (`environment.prod.ts` for `ng build`): `googleMapsApiKey`, `apiUrl`, `wsUrl`, `defaultCenter`. The Maps key is a browser key and is visible to users, so restrict it by HTTP referrer.

## REST API

| Method & path | Role | Notes |
|---|---|---|
| `POST /api/auth/register` | public | `{name,email,password,role}`; role `PARENT` or `DRIVER` only |
| `POST /api/auth/login` | public | returns `{token, user}` |
| `GET /api/auth/me` | any | current user |
| `GET /api/admin/users` | ADMIN | `{ADMIN:[…], DRIVER:[…], PARENT:[…]}` |
| `POST /api/admin/users` | ADMIN | create any role, including ADMIN |
| `DELETE /api/admin/users/{id}` | ADMIN | also removes their subscriptions and unassigns them as driver |
| `GET /api/admin/buses`, `GET /api/admin/buses/active` | ADMIN | |
| `POST /api/admin/buses`, `PUT /api/admin/buses/{id}`, `DELETE /api/admin/buses/{id}` | ADMIN | `{busNumber, driverId, source, destination}` |
| `PUT /api/admin/buses/{id}/route` | ADMIN | `{stops:[{id?,name,lat,lng,arrivalTime}], routePolyline, source?, destination?}` |
| `POST /api/admin/assign-bus`, `POST /api/admin/unassign-bus` | ADMIN | `{parentId, busId}` |
| `POST /api/admin/updates`, `PUT /api/admin/updates/{id}`, `DELETE /api/admin/updates/{id}` | ADMIN | broadcast to `/topic/updates` |
| `GET /api/updates` | any | latest 50 announcements |
| `GET /api/buses/{id}` | allowed viewers | admin; the bus's driver; parents assigned or subscribed |
| `GET /api/driver/bus`, `POST /api/driver/shift/start`, `POST /api/driver/shift/end` | DRIVER | starting a shift begins a new trip |
| `GET /api/parent/buses` | PARENT | assigned + subscribed buses |
| `GET /api/parent/buses/available` | PARENT | buses the parent may subscribe to |
| `GET/POST /api/parent/subscriptions`, `DELETE /api/parent/subscriptions/{id}` | PARENT | POST `{busId, targetStopId}` creates or updates |

Errors come back as `{status, error, message, fieldErrors, timestamp}`.

## Real-time (STOMP over SockJS at `/ws`)

Send `Authorization: Bearer <jwt>` as a header of the STOMP `CONNECT` frame.

| Destination | Direction | Who |
|---|---|---|
| `/app/bus.updateLocation` | driver → server | `{lat, lng, busId?, heading?, speed?}`; only from a driver, for their own bus, while on shift |
| `/topic/bus/{busId}` | server → client | admin, that bus's driver, parents assigned or subscribed |
| `/topic/admin/all-buses` | server → client | admin only (God View) |
| `/topic/updates` | server → client | everyone; `{action: CREATED/UPDATED/DELETED, update}` |
| `/topic/user/{userId}/alerts` | server → client | only that user; `{message: "Bus 12 reached Lake Road", …}` |
| `/user/queue/errors` | server → client | the sender, e.g. "Start your shift before sending your location" |

`StompAuthChannelInterceptor` checks every `SUBSCRIBE` against these rules and rejects any client `SEND` other than drivers to `/app/bus.updateLocation`, so nobody can publish fake positions straight to a topic.

## How geofencing works

`GeofencingService` runs on every accepted GPS fix:
1. Computes the Haversine distance from the bus to each stop on its route.
2. For each stop *i* within the radius, finds subscriptions whose target stop is stop *i+1*.
3. Inserts `(tripId, userId, stopId)` into `geofence_alerts`. A unique index makes a repeat insert fail, so each alert fires once per trip, even across concurrent updates or a server restart. Entries expire after 2 days.
4. Sends `"Bus [busNumber] reached [stop name]"` to `/topic/user/{userId}/alerts`.

A trip is one driver shift: **Start Shift** issues a new `tripId`.

## Choices I made where the brief left room

- **No public admin sign-up.** `/register` accepts PARENT and DRIVER only. The first admin comes from `ADMIN_EMAIL`/`ADMIN_PASSWORD`; admins can create more.
- **Parents can subscribe to any bus** by default (the brief says parents see "assigned or subscribed" buses). Set `PARENTS_CAN_SUBSCRIBE_ANY_BUS=false` to restrict subscriptions to assigned buses.
- **One subscription per parent per bus**, holding at most one target stop. A target on the first stop can't alert (there's no prior stop), so the UI disables it.
- **One bus per driver.** Assigning a driver who already has a bus is rejected.
- **GPS is ignored while off shift**, so a stale tab can't move a bus.
- **Stop ids are stable** across route edits so parents keep their target stop. If a stop is deleted, affected subscriptions keep following the bus but lose their target stop.
- **Announcements can also be edited** (`PUT /api/admin/updates/{id}`), since the brief mentions "posts or modifies".
- The route is saved as the Directions API `overview_polyline` (encoded, simplified). The client decodes it locally, so viewing a route makes no Google API call.
- Markers use `<map-marker>` as the brief specifies. Google has deprecated `google.maps.Marker` in favour of Advanced Markers (which need a Map ID); it still works, and moving to `<map-advanced-marker>` later is a small change.
- The in-memory STOMP broker is fine for one server instance. To run several, switch to a broker relay (RabbitMQ/ActiveMQ) in `WebSocketConfig`.

## Tests

```bash
cd server && ./mvnw test                  # GeofencingService unit tests
cd client && npx ng test --watch=false    # polyline helper tests

# End-to-end against running server + client (admin admin@school.test / admin123):
cd e2e && npm install
npm run api                               # 33 checks: auth, RBAC, STOMP isolation, routes, bulletin, geofencing
CHROME_PATH=/path/to/chrome npm run ui    # drives all three dashboards in a browser
```

Chrome logs "Permissions policy violation: unload is not allowed" from `sockjs-client`. It's harmless.
