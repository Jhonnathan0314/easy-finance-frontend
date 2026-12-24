import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Iconos SVG de trazo (24x24, `currentColor`) usados por la navegación y los controles del layout.
 * Un único set consistente: grosor, terminaciones y tamaño comunes; el color lo hereda del texto.
 */
export const ICON_PATHS = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
  bolt: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  summary: ['M5 21V11', 'M12 21V4', 'M19 21v-7'],
  members: ['M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2', 'M10 11a4 4 0 100-8 4 4 0 000 8z', 'M21 21v-2a4 4 0 00-3-3.9', 'M16 3.1a4 4 0 010 7.8'],
  income: ['M3 7a2 2 0 012-2h13v4', 'M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2z', 'M16 14.5h.01'],
  expense: ['M6 2h12v20l-3-2-3 2-3-2-3 2z', 'M9 7h6', 'M9 11h6'],
  budget: ['M12 3a9 9 0 109 9h-9z', 'M15 3.5a9 9 0 015.5 5.5H15z'],
  debt: ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z', 'M14 2v6h6', 'M9 15h6'],
  receivable: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M15 9l-6 6', 'M9 10v5h5'],
  card: ['M2 6a2 2 0 012-2h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2z', 'M2 10h20', 'M6 15h4'],
  bank: ['M3 21h18', 'M5 21V10', 'M9 21V10', 'M15 21V10', 'M19 21V10', 'M12 3L3 9h18z'],
  funds: ['M12 2l10 5-10 5L2 7z', 'M2 12l10 5 10-5', 'M2 17l10 5 10-5'],
  assets: ['M3 8h18v12H3z', 'M8 8V5a1 1 0 011-1h6a1 1 0 011 1v3', 'M3 13h18'],
  netWorth: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'],
  project: ['M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z'],
  search: ['M11 4a7 7 0 100 14 7 7 0 000-14z', 'M21 21l-5-5'],
  flows: ['M4 8h14', 'M14 4l4 4-4 4', 'M20 16H6', 'M10 12l-4 4 4 4'],
  forecast: ['M3 3v18h18', 'M7 15l4-4 3 3 6-6'],
  bell: ['M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 01-3.4 0'],
  tag: ['M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z', 'M7.5 7.5h.01'],
  import: ['M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  export: ['M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
  audit: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M9 12l2 2 4-4'],
  chevron: ['M6 9l6 6 6-6'],
  chevronRight: ['M9 6l6 6-6 6'],
  arrowRight: ['M5 12h14', 'M13 6l6 6-6 6'],
  notes: ['M5 3h11a2 2 0 012 2v6', 'M5 3v16a2 2 0 002 2h5', 'M9 8h5', 'M9 12h3', 'M20.4 14.6a1.6 1.6 0 010 2.3L15 22.3l-3.3.7.7-3.3 5.4-5.4a1.6 1.6 0 012.3 0z'],
  installments: ['M2 6a2 2 0 012-2h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2z', 'M2 10h20', 'M6 15h4', 'M14 15h4'],
  menu: ['M3 6h18', 'M3 12h18', 'M3 18h18'],
  close: ['M6 6l12 12', 'M18 6L6 18']
} as const;

export type IconName = keyof typeof ICON_PATHS;

@Component({
  selector: 'ef-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: inline-flex;
        flex: none;
        width: 1.25rem;
        height: 1.25rem;
      }
      svg {
        width: 100%;
        height: 100%;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    `
  ],
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `
})
export class IconComponent {
  readonly name = input.required<IconName>();
  protected readonly paths = computed(() => ICON_PATHS[this.name()]);
}
