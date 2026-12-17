import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './services';
import { LoginComponent } from './login/login';
import { LibraryComponent } from './library/library';

// Гостя направляем на вход, пользователя с действующим токеном — в медиатеку.
export const routes: Routes = [
  // Главный адрес и неизвестные адреса направляем в медиатеку.
  { path: '', pathMatch: 'full', redirectTo: 'library' },
  // Если пользователь уже вошёл, форма входа ему не нужна.
  { path: 'login', component: LoginComponent, canActivate: [() => !inject(AuthService).isAuthenticated() || inject(Router).parseUrl('/library')] },
  // Без действующего токена медиатека недоступна.
  { path: 'library', component: LibraryComponent, canActivate: [() => inject(AuthService).isAuthenticated() || inject(Router).parseUrl('/login')] },
  { path: '**', redirectTo: 'library' }
];
