import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';

import { IconComponent } from '../../../shared/ui/icon.component';

/** Selector de archivos con arrastrar y soltar; valida formato y tamaño antes de subir. */
@Component({
  selector: 'taji-cu42-evidence-picker',
  imports: [IconComponent],
  template: `
    <div class="drop" [class.over]="over()" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)"
         (drop)="$event.preventDefault(); over.set(false); add($any($event).dataTransfer?.files)">
      <taji-icon name="upload" [size]="20" />
      <span><b>Arrastra archivos</b> o
        <label class="link">selecciónalos<input type="file" multiple class="sr-only" [attr.accept]="accept()"
               (change)="add($any($event.target).files); $any($event.target).value = ''" /></label></span>
      <small>{{ hint() }}</small>
    </div>
    @if (rejected(); as message) { <p class="rejected" role="alert">{{ message }}</p> }
    @if (files().length) {
      <ul class="files">
        @for (file of files(); track $index) {
          <li><taji-icon [name]="file.type.startsWith('image/') ? 'image' : 'file-text'" [size]="15" />
            <span class="name">{{ file.name }}</span><small>{{ size(file.size) }}</small>
            <button type="button" class="icon-button small" (click)="remove($index)" [attr.aria-label]="'Quitar ' + file.name">
              <taji-icon name="x" [size]="13" /></button></li>
        }
      </ul>
    }
  `,
  styleUrl: './evidence-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidencePickerComponent {
  readonly files = model<File[]>([]);
  readonly extensions = input<string[]>(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'doc', 'docx']);
  readonly maxMb = input(10);
  readonly maxFiles = input(10);
  readonly over = signal(false);
  readonly rejected = signal<string | null>(null);

  accept(): string {
    return this.extensions().map((e) => '.' + e).join(',');
  }

  hint(): string {
    return `${this.extensions().join(', ').toUpperCase()} · máx. ${this.maxMb()} MB por archivo`;
  }

  add(list: FileList | null | undefined): void {
    if (!list) return;
    const accepted: File[] = [];
    const errors: string[] = [];
    for (const file of Array.from(list)) {
      const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
      if (!this.extensions().includes(ext)) errors.push(`${file.name}: formato no permitido`);
      else if (file.size > this.maxMb() * 1024 * 1024) errors.push(`${file.name}: supera ${this.maxMb()} MB`);
      else if (!file.size) errors.push(`${file.name}: archivo vacío`);
      else accepted.push(file);
    }
    const next = [...this.files(), ...accepted];
    if (next.length > this.maxFiles()) errors.push(`Máximo ${this.maxFiles()} archivos.`);
    this.files.set(next.slice(0, this.maxFiles()));
    this.rejected.set(errors.length ? errors.join(' · ') : null);
  }

  remove(index: number): void {
    this.files.set(this.files().filter((_, i) => i !== index));
  }

  size(bytes: number): string {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
