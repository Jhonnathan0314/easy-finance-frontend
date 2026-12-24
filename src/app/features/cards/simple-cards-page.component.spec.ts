import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCard } from '../../core/cards/simple-cards.models';
import { SimpleCardsPageComponent } from './simple-cards-page.component';

describe('SimpleCardsPageComponent', () => {
  const card: SimpleCard = {
    paymentMethodId: 5,
    name: 'Visa Platinum',
    ownerName: 'Jonatan',
    creditLimit: 20_000_000,
    debtTotal: 1_200_000,
    reserved: 500_000,
    pendingToReserve: 700_000,
    nextPayment: 500_000,
    nextPaymentDate: '2027-01-02',
    openCyclePayment: 300_000,
    paymentDate: '2027-02-02',
    nextCut: '2027-01-15',
    cutDay: 15,
    paymentDay: 2,
    configured: true,
    consumptions: []
  };

  function configure(cards: SimpleCard[] = [card]) {
    const api = {
      overview: jasmine.createSpy('overview').and.returnValue(of({ asOf: '2026-12-16', cards })),
      configure: jasmine.createSpy('configure').and.returnValue(of({}))
    };
    TestBed.configureTestingModule({
      imports: [SimpleCardsPageComponent],
      providers: [
        provideRouter([]),
        { provide: SimpleCardsApiService, useValue: api },
        { provide: AccountStore, useValue: { selectedAccountId: signal(1) } }
      ]
    });
    const fixture = TestBed.createComponent(SimpleCardsPageComponent);
    fixture.detectChanges();
    return { fixture, router: TestBed.inject(Router) };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('muestra la imagen solo en tarjetas con nombre conocido', () => {
    const { fixture } = configure();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="card-art-5"]')).toBeNull();
    fixture.componentInstance.cards.set([{ ...card, paymentMethodId: 6, name: 'VISA INFINITE JONATAN' }]);
    fixture.detectChanges();
    const img = root.querySelector('[data-testid="card-art-6"]') as HTMLImageElement | null;
    expect(img?.getAttribute('src')).toBe('cards/visa-infinite.png');
    expect(img?.alt).toContain('Visa Infinite');
  });

  it('shows at most the card label-free layout and exposes the direct closing action', async () => {
    const { fixture, router } = configure();
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.cards-grid')).not.toBeNull();
    expect(root.textContent).not.toContain('Tarjeta</span>');
    const close = Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes('Realizar cierre'));
    expect(close).toBeTruthy();
    close?.click();
    expect(navigate).toHaveBeenCalledWith(
      ['/app/accounts', 1, 'expenses', 'credit-card-closing'],
      { queryParams: { paymentMethodId: 5 } }
    );
  });

  it('consolidates the missing configuration message while preserving available debt indicators', () => {
    const incomplete = { ...card, creditLimit: null, configured: false };
    const { fixture } = configure([incomplete]);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Sin configurar: algunos datos de cupo o calendario no están disponibles.');
    expect(root.textContent).toContain('Deuda total');
    expect(root.textContent).toContain('1.200.000');
    expect(root.textContent).not.toContain('Tarjeta</span>');
  });
});
