import { Component, input } from '@angular/core';

import { fundWarningText } from '../../core/funds/funds-errors';
import { FundWarning } from '../../core/funds/funds.models';
import { FUNDS_STYLES } from './funds-styles';

/** Advertencias de datos de fondos (OVER_RESERVED, FUND_REFERENCE_*): informativas, nunca bloquean ni ajustan datos. */
@Component({
  selector: 'ef-fund-warnings',
  standalone: true,
  styles: [FUNDS_STYLES],
  template: `
    @if (warnings().length) {
      <section class="notice" role="note" data-testid="fund-warnings" aria-label="Advertencias de datos">
        <ul class="plain">
          @for (w of warnings(); track $index) { <li [attr.data-testid]="'fund-warning-' + w.code">{{ text(w) }}</li> }
        </ul>
      </section>
    }
  `
})
export class FundWarningsComponent {
  readonly warnings = input<FundWarning[], FundWarning[] | null | undefined>([], { transform: (v) => v ?? [] });
  protected readonly text = fundWarningText;
}
