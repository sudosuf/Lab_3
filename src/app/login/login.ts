import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../services';

@Component({ selector: 'app-login', imports: [ReactiveFormsModule], templateUrl: './login.html' })
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  // Один компонент показывает форму входа или регистрации в зависимости от режима.
  registerMode = false;
  loading = false;
  error = '';
  message = '';
  // Правила проверки полей формы входа и регистрации.
  form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/^\S(?:.*\S)?$/)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]]
  });
  // При смене режима очищаем поля и сообщения предыдущей попытки.
  toggle() { this.registerMode = !this.registerMode; this.error = ''; this.message = ''; this.form.reset(); }
  // Отправляем форму в выбранном режиме и показываем результат на странице.
  submit() {
    // Показываем ошибки для всех полей, даже если пользователь их не заполнял.
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading) return;
    this.loading = true; this.error = ''; this.message = '';
    const { username, password } = this.form.getRawValue();
    // После регистрации пользователь отдельно выполняет вход.
    if (this.registerMode) {
      this.auth.register(username, password).subscribe({
        next: () => { this.loading = false; this.registerMode = false; this.form.controls.password.reset(); this.message = 'Аккаунт создан. Теперь войдите в него.'; this.cdr.markForCheck(); },
        error: err => { this.loading = false; this.error = err.status === 409 ? 'Это имя пользователя уже занято.' : 'Не удалось создать аккаунт. Проверьте подключение к серверу.'; this.cdr.markForCheck(); }
      });
    } else {
      // При успешном входе сохраняем JWT и открываем медиатеку.
      this.auth.login(username, password).subscribe({
        next: result => { this.loading = false; this.auth.setToken(result.token); void this.router.navigateByUrl('/library'); },
        error: err => { this.loading = false; this.error = err.status === 401 ? 'Неверное имя пользователя или пароль.' : 'Не удалось подключиться к серверу.'; this.cdr.markForCheck(); }
      });
    }
  }
}
