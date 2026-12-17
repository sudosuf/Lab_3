import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AudioInfo, AudioService, AuthService } from '../services';

@Component({ selector: 'app-library', imports: [FormsModule, DatePipe, DecimalPipe], templateUrl: './library.html' })
export class LibraryComponent {
  private api = inject(AudioService);
  private cdr = inject(ChangeDetectorRef);
  auth = inject(AuthService);
  // Все файлы текущего пользователя и отдельный список после поиска и фильтрации.
  files: AudioInfo[] = [];
  visible: AudioInfo[] = [];
  // Применённые значения поиска и фильтра; draft — поля ещё открытой панели.
  search = ''; from = ''; to = '';
  draftFrom = ''; draftTo = '';
  // Вид и сортировка определяют представление одного и того же списка.
  view: 'grid' | 'list' = 'grid';
  sort: 'fileName' | 'uploadedAt' | 'updatedAt' | 'sizeBytes' = 'updatedAt';
  descending = true;
  filtersOpen = false; modalOpen = false; saving = false; loading = true;
  editing?: AudioInfo; name = ''; file?: File; error = ''; pageError = '';
  downloadError = '';
  // Выбранный для удаления файл и состояние подтверждения.
  deletingFile?: AudioInfo;
  deleting = false;
  deleteError = '';
  // Идентификаторы файлов, которые сейчас скачиваются: повторная загрузка блокируется.
  downloading = new Set<number>();
  constructor() { this.load(); }
  // Загружаем только файлы владельца; их количество отображается в верхней плашке.
  load() {
    this.loading = true; this.pageError = '';
    // После асинхронного ответа помечаем компонент для обновления страницы.
    this.api.list().subscribe({ next: files => { this.files = files; this.updateVisible(); this.loading = false; this.cdr.markForCheck(); }, error: () => { this.loading = false; this.pageError = 'Не удалось загрузить файлы. Проверьте, запущен ли сервер.'; this.cdr.markForCheck(); } });
  }
  // Обновляем список карточек или строк таблицы с учётом поиска, дат и сортировки.
  updateVisible(): void {
    const query = this.search.trim().toLocaleLowerCase();
    this.visible = this.files.filter(f => {
      // Границы относятся к местным датам и включают выбранные дни целиком.
      const date = new Date(f.uploadedAt);
      const start = this.from ? new Date(this.from + 'T00:00:00') : null;
      const end = this.to ? new Date(this.to + 'T23:59:59.999') : null;
      return f.fileName.toLocaleLowerCase().includes(query) && (!start || date >= start) && (!end || date <= end);
    }).sort ( (a, b) => {
      const left = a[this.sort], right = b[this.sort];
      const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'ru', { sensitivity: 'base' });
      return this.descending ? -result : result;
    });
  }
  // Повторное нажатие на заголовок таблицы меняет направление сортировки.
  setSort(sort: typeof this.sort) { if (this.sort === sort) this.descending = !this.descending; else { this.sort = sort; this.descending = sort !== 'fileName'; } this.updateVisible(); }
  // Управление боковой панелью фильтров.
  openFilters() { this.draftFrom = this.from; this.draftTo = this.to; this.filtersOpen = true; }
  applyFilters() { if (this.draftFrom && this.draftTo && this.draftFrom > this.draftTo) return; this.from = this.draftFrom; this.to = this.draftTo; this.filtersOpen = false; this.updateVisible(); }
  clearFilters() { this.draftFrom = ''; this.draftTo = ''; this.from = ''; this.to = ''; this.filtersOpen = false; this.updateVisible(); }
  // Запрашиваем подтверждение перед необратимым удалением файла.
  confirmDelete(file: AudioInfo) { this.deletingFile = file; this.deleteError = ''; }
  deleteFile() {
    const file = this.deletingFile;
    if (!file || this.deleting) return;
    this.deleting = true; this.deleteError = '';
    this.api.delete(file.id).subscribe({
      next: () => {
        this.files = this.files.filter(item => item.id !== file.id);
        this.updateVisible();
        this.deleting = false; this.deletingFile = undefined; this.cdr.markForCheck();
      },
      error: () => { this.deleting = false; this.deleteError = 'Не удалось удалить файл. Попробуйте ещё раз.'; this.cdr.markForCheck(); }
    });
  }
  // Скачиваем файл и сохраняем его в браузере; при необходимости добавляем расширение.
  download(file: AudioInfo) {
    if (this.downloading.has(file.id)) return;
    this.downloading.add(file.id);
    this.downloadError = '';
    this.api.download(file.id).subscribe({
      next: blob => {
        // Если название без расширения, подбираем его по типу сохранённого аудио.
        const extensions: Record<string, string> = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/opus': '.opus', 'audio/flac': '.flac', 'audio/x-flac': '.flac', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/webm': '.webm' };
        let name = file.fileName.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim() || 'audio';
        if (!/\.[a-z0-9]{1,8}$/i.test(name)) name += extensions[file.contentType.toLowerCase().split(';')[0]] ?? '';
        // Временная ссылка запускает скачивание; затем освобождаем объектный URL.
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = name;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.downloading.delete(file.id); this.cdr.markForCheck();
      },
      error: () => { this.downloading.delete(file.id); this.downloadError = 'Не удалось скачать аудиофайл. Попробуйте ещё раз.'; this.cdr.markForCheck(); }
    });
  }
  // Подготовка формы добавления или редактирования и выбор файла.
  openModal(file?: AudioInfo) { this.editing = file; this.name = file?.fileName ?? ''; this.file = undefined; this.error = ''; this.modalOpen = true; }
  chooseFile(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0];
    if (!this.editing && this.file && !this.name.trim()) this.name = this.file.name;
  }
  // Проверяем поля формы и отправляем файл или изменения на сервер.
  save() {
    const name = this.name.trim();
    if (!name || name.length > 200) { this.error = 'Введите название от 1 до 200 символов.'; return; }
    if (!this.editing && !this.file) { this.error = 'Выберите аудиофайл.'; return; }
    if (this.file && (!this.file.type.startsWith('audio/') || this.file.size === 0 || this.file.size > 10 * 1024 * 1024)) { this.error = 'Выберите аудиофайл размером от 1 байта до 10 МБ.'; return; }
    // FormData передаёт текстовые поля и двоичное содержимое одним запросом.
    const data = new FormData(); data.append('name', name); data.append('author', this.auth.username());
    if (this.file) data.append('audio', this.file);
    this.saving = true; this.error = '';
    this.api.save(data, this.editing?.id).subscribe({
      next: () => { this.saving = false; this.modalOpen = false; this.load(); this.cdr.markForCheck(); },
      error: err => { this.saving = false; this.error = typeof err.error === 'string' && err.error.length < 300 ? err.error : 'Не удалось сохранить файл. Попробуйте ещё раз.'; this.cdr.markForCheck(); }
    });
  }
}
