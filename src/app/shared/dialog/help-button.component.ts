import { Component, inject, input } from '@angular/core';

import { DialogService } from './dialog.service';

/** Botón «?» que abre una explicación breve en el diálogo existente, para no ocupar la pantalla con texto de ayuda. */
@Component({
  selector: 'ef-help-button',
  standalone: true,
  template: `<button type="button" class="help-button" [attr.aria-label]="'Ayuda: ' + title()" [title]="title()" (click)="open()" data-testid="help-button">?</button>`,
  styles: [
    `
      .help-button {
        width: 1.5rem;
        height: 1.5rem;
        padding: 0;
        border: 1px solid var(--color-border);
        border-radius: 50%;
        background: var(--color-bg);
        color: var(--color-text-secondary);
        font: inherit;
        font-size: 0.85rem;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
      }

      .help-button:hover,
      .help-button:focus-visible {
        color: var(--color-text);
        border-color: var(--color-text-secondary);
      }
    `
  ]
})
export class HelpButtonComponent {
  private readonly dialog = inject(DialogService);
  readonly title = input.required<string>();
  readonly message = input.required<string>();

  protected open(): void {
    void this.dialog.inform({ title: this.title(), message: this.message() });
  }
}
