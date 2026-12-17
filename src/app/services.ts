import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

// Метаданные аудио, которые сервер возвращает для списка файлов.
export interface AudioInfo { id: number; fileName: string; contentType: string; sizeBytes: number; uploadedAt: string; updatedAt: string; author: string; }
interface TokenPayload { exp: number; sub?: string; [key: string]: unknown; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private timer?: ReturnType<typeof setTimeout>;
  constructor() { this.scheduleExpiry(); }
  // Читаем срок действия и имя пользователя из JWT в localStorage.
  private payload(): TokenPayload | null {
    try {
      const token = localStorage.getItem('token');
      if (!token || token.split('.').length !== 3) return null;
      const raw = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw), c => c.charCodeAt(0)))) as TokenPayload;
    } catch { return null; }
  }
  // На клиенте проверяем срок токена; подпись и права дополнительно проверяет сервер.
  isAuthenticated(): boolean { const p = this.payload(); return !!p && typeof p.exp === 'number' && p.exp * 1000 > Date.now(); }
  username(): string { const p = this.payload(); return String(p?.sub ?? p?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ?? 'Пользователь'); }
  login(username: string, password: string) { return this.http.post<{ token: string }>('/api/auth/login', { username, password }); }
  register(username: string, password: string) { return this.http.post('/api/auth/register', { username, password }); }
  // Сохраняем токен после входа и заново запускаем таймер завершения сессии.
  setToken(token: string) { localStorage.setItem('token', token); this.scheduleExpiry(); }
  // После окончания срока действия возвращаем пользователя на страницу входа.
  private scheduleExpiry() {
    clearTimeout(this.timer);
    const p = this.payload();
    if (p && typeof p.exp === 'number' && p.exp * 1000 > Date.now()) {
      this.timer = setTimeout(() => this.logout(), Math.min(p.exp * 1000 - Date.now(), 2147483647));
    } else if (localStorage.getItem('token')) localStorage.removeItem('token');
  }
  // При выходе удаляем токен и открываем форму входа.
  logout() { clearTimeout(this.timer); localStorage.removeItem('token'); void this.router.navigateByUrl('/login'); }
}

// Добавляем токен к запросам аудио и обрабатываем завершение сессии.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = localStorage.getItem('token');
  const authenticatedRequest = req.url.startsWith('/api/audio');
  if (authenticatedRequest && !auth.isAuthenticated()) {
    auth.logout();
    return throwError(() => new Error('Сессия завершена'));
  }
  // Ответ 401 означает, что сервер не принял токен: завершаем сессию.
  return next(authenticatedRequest && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req).pipe(
    catchError((error: HttpErrorResponse) => { if (authenticatedRequest && error.status === 401) auth.logout(); return throwError(() => error); })
  );
};

@Injectable({ providedIn: 'root' })
export class AudioService {
  private http = inject(HttpClient);
  // Список содержит только файлы текущего пользователя.
  list() { return this.http.get<AudioInfo[]>('/api/audio/audio'); }
  // Получаем содержимое файла с токеном через общий перехватчик запросов.
  download(id: number) { return this.http.get(`/api/audio/audio/${id}/download`, { responseType: 'blob' }); }
  // Удаляем запись и содержимое файла в базе данных.
  delete(id: number) { return this.http.delete(`/api/audio/audio/${id}`); }
  // Без идентификатора создаём запись, с идентификатором — обновляем.
  save(data: FormData, id?: number) { return id === undefined ? this.http.post('/api/audio/audio', data) : this.http.put(`/api/audio/audio/${id}`, data); }
}
