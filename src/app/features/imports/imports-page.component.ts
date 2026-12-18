import { Component, computed, inject, signal } from '@angular/core';

import { IMPORT_TYPES, importTypeConfig } from '../../core/imports/import-types';
import { AccountStore } from '../../core/state/account.store';
import { ImportTypeKey } from '../../shared/models';
import { ImportPanelComponent } from './import-panel.component';

@Component({
  selector: 'ef-imports-page',
  standalone: true,
  imports: [ImportPanelComponent],
  styleUrl: './imports-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Importaciones</h1>
          <p class="page-subtitle">{{ subtitle() }}</p>
        </div>
      </div>

      <div class="mode-tabs" role="tablist" aria-label="Tipo de importación" (keydown)="onKeydown($event)">
        @for (type of types; track type.key) {
          <button
            type="button"
            role="tab"
            [id]="'import-tab-' + type.key"
            [attr.aria-selected]="active() === type.key"
            [attr.aria-controls]="'import-panel'"
            [attr.tabindex]="active() === type.key ? 0 : -1"
            [class.active]="active() === type.key"
            (click)="active.set(type.key)"
          >
            {{ type.label }}@if (type.requiresAdmin) { <span class="tab-note"> (administradores)</span> }
          </button>
        }
      </div>

      <div id="import-panel" role="tabpanel" [attr.aria-labelledby]="'import-tab-' + active()" tabindex="0">
        <ef-import-panel [config]="config()" [accountId]="accountId()" />
      </div>
    </section>
  `
})
export class ImportsPageComponent {
  private readonly accountStore = inject(AccountStore);

  readonly types = IMPORT_TYPES;
  readonly active = signal<ImportTypeKey>('expenses');
  readonly config = computed(() => importTypeConfig(this.active()));
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly subtitle = computed(() => {
    const name = this.accountStore.selectedAccount()?.name;
    return name ? `Importaciones de la cuenta «${name}».` : 'Importaciones de la cuenta.';
  });

  /** Navegación por teclado del patrón WAI-ARIA para pestañas: flechas, Inicio y Fin. */
  onKeydown(event: KeyboardEvent): void {
    const keys = IMPORT_TYPES.map((type) => type.key);
    const index = keys.indexOf(this.active());
    let next = index;

    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % keys.length;
        break;
      case 'ArrowLeft':
        next = (index - 1 + keys.length) % keys.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = keys.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.active.set(keys[next]);
    setTimeout(() => (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`#import-tab-${keys[next]}`)?.focus());
  }
}
