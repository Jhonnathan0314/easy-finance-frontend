import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountStore } from '../../core/state/account.store';
import { AccountResponseDto } from '../../shared/models';
import { ImportsPageComponent } from './imports-page.component';

const account: AccountResponseDto = { id: 5, name: 'Casa Familiar', description: null, status: 'ACTIVE', currentUserRole: 'ACCOUNT_MEMBER', createdAt: '', updatedAt: '' };

describe('ImportsPageComponent', () => {
  let fixture: ComponentFixture<ImportsPageComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ImportsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AccountStore, useValue: { selectedAccount: signal(account), selectedAccountId: signal(5) } }]
    });
    fixture = TestBed.createComponent(ImportsPageComponent);
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const tabs = () => Array.from(el().querySelectorAll<HTMLButtonElement>('[role="tab"]'));

  it('muestra el nombre de la cuenta y no su id', () => {
    const subtitle = el().querySelector('.page-subtitle')!.textContent!;
    expect(subtitle).toContain('Casa Familiar');
    expect(subtitle).not.toContain('5');
  });

  it('expone seis pestañas con roles ARIA correctos y una sola seleccionada', () => {
    expect(el().querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs().map((tab) => tab.textContent!.trim().split(' (')[0])).toEqual(['Gastos', 'Ingresos', 'Deudas', 'Presupuesto anual', 'Categorías', 'Medios de pago']);
    expect(tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true').length).toBe(1);
    expect(tabs()[0].getAttribute('tabindex')).toBe('0');
    expect(tabs()[1].getAttribute('tabindex')).toBe('-1');
    const panel = el().querySelector('[role="tabpanel"]')!;
    expect(panel.getAttribute('aria-labelledby')).toBe('import-tab-expenses');
  });

  it('navega con flechas, Inicio y Fin', () => {
    const list = el().querySelector<HTMLElement>('[role="tablist"]')!;
    const press = (key: string) => {
      list.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };

    press('ArrowRight');
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    press('ArrowLeft');
    press('ArrowLeft');
    expect(tabs()[5].getAttribute('aria-selected')).toBe('true');
    press('Home');
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    press('End');
    expect(tabs()[5].getAttribute('aria-selected')).toBe('true');
  });

  it('marca las pestañas de administrador y explica la restricción a un miembro', () => {
    tabs()[4].click();
    fixture.detectChanges();
    expect(tabs()[4].textContent).toContain('administradores');
    expect(el().querySelector('[data-testid="blocked-reason"]')!.textContent).toContain('administrador');
    expect(el().querySelector('[role="tabpanel"]')!.getAttribute('aria-labelledby')).toBe('import-tab-categories');
  });
});
