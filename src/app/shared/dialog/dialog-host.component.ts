import { Component, ElementRef, HostListener, effect, inject, signal, viewChild } from '@angular/core';
import { DialogRequest, DialogService } from './dialog.service';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Se monta una sola vez en la raíz de la aplicación y muestra el diálogo activo de `DialogService`. */
@Component({
  selector: 'ef-dialog-host',
  standalone: true,
  template: `
    @if (dialog.current(); as request) {
      <div class="dialog-backdrop" (mousedown)="onBackdrop($event, request)">
        <div
          #panel
          class="dialog-panel"
          [attr.role]="request.kind === 'confirm' ? 'alertdialog' : 'dialog'"
          aria-modal="true"
          aria-labelledby="ef-dialog-title"
          [attr.aria-describedby]="request.options.message ? 'ef-dialog-message' : null"
          data-testid="app-dialog"
        >
          <h2 id="ef-dialog-title" class="dialog-title">{{ request.options.title }}</h2>
          @if (request.options.message) {
            <p id="ef-dialog-message" class="dialog-message">{{ request.options.message }}</p>
          }
          @if (request.kind === 'prompt') {
            <form class="dialog-form" (submit)="submitPrompt($event, request)" novalidate>
              <label class="dialog-label" for="ef-dialog-input">{{ request.options.label }}</label>
              <input
                id="ef-dialog-input"
                #input
                [type]="request.options.inputType ?? 'text'"
                [attr.step]="request.options.inputType === 'number' ? 'any' : null"
                [value]="value()"
                [attr.aria-invalid]="error() ? 'true' : null"
                [attr.aria-describedby]="error() ? 'ef-dialog-error' : null"
                (input)="value.set($any($event.target).value); error.set(null)"
                data-testid="app-dialog-input"
              />
              @if (error()) {
                <p id="ef-dialog-error" class="dialog-error" role="alert">{{ error() }}</p>
              }
              <div class="dialog-actions">
                <button class="button secondary" type="button" (click)="cancel(request)" data-testid="app-dialog-cancel">{{ request.options.cancelLabel ?? 'Cancelar' }}</button>
                <button class="button" type="submit" data-testid="app-dialog-confirm">{{ request.options.confirmLabel ?? 'Aceptar' }}</button>
              </div>
            </form>
          } @else {
            <div class="dialog-actions">
              @if (!request.options.infoOnly) {
                <button class="button secondary" type="button" (click)="cancel(request)" data-testid="app-dialog-cancel">{{ request.options.cancelLabel ?? 'Cancelar' }}</button>
              }
              @if (request.options.alternateLabel) {
                <button class="button secondary" type="button" (click)="alternate(request)" data-testid="app-dialog-alternate">{{ request.options.alternateLabel }}</button>
              }
              <button
                class="button"
                [class.btn-danger]="request.options.destructive"
                type="button"
                (click)="accept(request)"
                data-testid="app-dialog-confirm"
              >{{ request.options.confirmLabel ?? 'Aceptar' }}</button>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
      .dialog-backdrop {
        position: fixed;
        inset: 0;
        z-index: 200;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: var(--color-overlay);
      }

      .dialog-panel {
        display: grid;
        gap: 0.75rem;
        width: min(100%, 28rem);
        max-height: calc(100dvh - 2rem);
        overflow-y: auto;
        border: 1px solid var(--color-border);
        border-radius: 8px;
        background: var(--color-bg-panel);
        color: var(--color-text);
        padding: 1.25rem 1.5rem;
      }

      .dialog-title {
        margin: 0;
        font-size: 1.15rem;
      }

      .dialog-message {
        margin: 0;
        color: var(--color-text-secondary);
        overflow-wrap: anywhere;
        white-space: pre-line;
      }

      .dialog-form {
        display: grid;
        gap: 0.5rem;
      }

      .dialog-label {
        font-weight: 600;
      }

      .dialog-error {
        margin: 0;
        color: var(--color-error-text);
        font-size: 0.9rem;
      }

      .dialog-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 0.25rem;
      }
    `
  ]
})
export class DialogHostComponent {
  protected readonly dialog = inject(DialogService);
  protected readonly value = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private previouslyFocused: HTMLElement | null = null;

  constructor() {
    effect(() => {
      const request = this.dialog.current();
      const panel = this.panel();

      if (!request) {
        this.restoreFocus();
        return;
      }
      if (!panel) {
        return;
      }
      if (!this.previouslyFocused) {
        const active = document.activeElement;
        this.previouslyFocused = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      this.value.set(request.options.initialValue ?? '');
      this.error.set(null);
      queueMicrotask(() => this.focusInitial(request, panel.nativeElement));
    });
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const request = this.dialog.current();
    if (!request) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancel(request);
      return;
    }
    if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  protected onBackdrop(event: MouseEvent, request: DialogRequest): void {
    if (event.target === event.currentTarget) {
      this.cancel(request);
    }
  }

  protected accept(request: DialogRequest): void {
    this.dialog.settle(request, true);
  }

  protected alternate(request: DialogRequest): void {
    this.dialog.settle(request, 'alternate');
  }

  protected cancel(request: DialogRequest): void {
    this.dialog.settle(request, request.kind === 'confirm' ? false : null);
  }

  protected submitPrompt(event: Event, request: DialogRequest): void {
    event.preventDefault();
    const text = this.value().trim();
    const options = request.options;
    const problem = (options.required !== false && !text ? 'Este dato es obligatorio.' : null) ?? (options.validate ? options.validate(text) : null);

    if (problem) {
      this.error.set(problem);
      return;
    }
    this.dialog.settle(request, text);
  }

  private focusInitial(request: DialogRequest, panel: HTMLElement): void {
    const target =
      request.kind === 'prompt'
        ? panel.querySelector<HTMLElement>('input')
        : request.options.destructive
          ? panel.querySelector<HTMLElement>('[data-testid="app-dialog-cancel"]')
          : panel.querySelector<HTMLElement>('[data-testid="app-dialog-confirm"]');

    target?.focus();
    if (target instanceof HTMLInputElement) {
      target.select();
    }
  }

  private trapFocus(event: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    const items = panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    if (!items.length) {
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (!panel?.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private restoreFocus(): void {
    const target = this.previouslyFocused;
    this.previouslyFocused = null;
    if (target && document.contains(target)) {
      target.focus();
    }
  }
}
