import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { take } from 'rxjs';

import { PersonalNoteApiService } from '../../core/notes/personal-note-api.service';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { DateTimeEsPipe } from '../../shared/format/format.pipes';

const MAX_LENGTH = 10000;

@Component({
  selector: 'ef-personal-note',
  standalone: true,
  imports: [DateTimeEsPipe, ScrollIntoViewDirective],
  styleUrl: './personal-note.component.scss',
  template: `
    <section class="panel personal-note-panel" efScrollIntoView aria-label="Notas personales">
      <div class="section-heading">
        <h2>Notas personales</h2>
        <button class="button secondary" type="button" (click)="close.emit()">Cerrar</button>
      </div>
      <p class="muted">Solo tú puedes ver esta nota. Úsala para recordar movimientos de dinero que no registras en el sistema.</p>

      @if (isLoading()) {
        <p class="muted">Cargando nota...</p>
      } @else {
        <textarea
          class="note-input"
          rows="10"
          aria-label="Nota personal"
          placeholder="Escribe aquí lo que necesites recordar..."
          [maxLength]="maxLength"
          [value]="draft()"
          (input)="onInput($event)"
        ></textarea>

        <div class="note-footer">
          <span class="muted">
            {{ draft().length }} / {{ maxLength }}
            @if (dirty()) {
              · Cambios sin guardar
            } @else if (savedAt(); as at) {
              · Guardado {{ at | dateTimeEs }}
            }
          </span>
          <button class="button btn-success" type="button" [disabled]="!dirty() || isSaving()" (click)="save()">
            {{ isSaving() ? 'Guardando...' : 'Guardar' }}
          </button>
        </div>

        @if (errorMessage(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }
      }
    </section>
  `
})
export class PersonalNoteComponent implements OnInit {
  private readonly api = inject(PersonalNoteApiService);

  readonly close = output<void>();
  readonly maxLength = MAX_LENGTH;
  readonly draft = signal('');
  readonly savedContent = signal('');
  readonly savedAt = signal<string | null>(null);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly dirty = computed(() => this.draft() !== this.savedContent());

  ngOnInit(): void {
    this.api
      .getNote()
      .pipe(take(1))
      .subscribe({
        next: (note) => {
          this.draft.set(note.content);
          this.savedContent.set(note.content);
          this.savedAt.set(note.updatedAt);
          this.isLoading.set(false);
        },
        error: () => {
          this.errorMessage.set('No se pudo cargar la nota. Intenta de nuevo.');
          this.isLoading.set(false);
        }
      });
  }

  onInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  save(): void {
    if (!this.dirty() || this.isSaving()) {
      return;
    }

    const content = this.draft();
    this.isSaving.set(true);
    this.errorMessage.set(null);
    this.api
      .saveNote(content)
      .pipe(take(1))
      .subscribe({
        next: (note) => {
          this.savedContent.set(note.content);
          this.savedAt.set(note.updatedAt);
          this.isSaving.set(false);
        },
        error: () => {
          this.errorMessage.set('No se pudo guardar la nota. Intenta de nuevo.');
          this.isSaving.set(false);
        }
      });
  }
}
