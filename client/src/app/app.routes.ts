import { Routes } from '@angular/router';
import { guestGuard, roleGuard } from './core/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'admin',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () => import('./pages/admin/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
  },
  {
    path: 'driver',
    canActivate: [roleGuard('DRIVER')],
    loadComponent: () => import('./pages/driver/driver-dashboard.component').then((m) => m.DriverDashboardComponent),
  },
  {
    path: 'parent',
    canActivate: [roleGuard('PARENT')],
    loadComponent: () => import('./pages/parent/parent-dashboard.component').then((m) => m.ParentDashboardComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: '**', redirectTo: 'login' },
];
