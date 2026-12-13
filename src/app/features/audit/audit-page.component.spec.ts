import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';

import { AuditApiService } from '../../core/audit/audit-api.service';
import { AuditEventPage } from '../../core/audit/audit.models';
import { AccountStore } from '../../core/state/account.store';
import { AuditPageComponent } from './audit-page.component';

describe('AuditPageComponent', () => {
  let fixture: ComponentFixture<AuditPageComponent>;
  let api: jasmine.SpyObj<AuditApiService>;
  let accountId: ReturnType<typeof signal<number | null>>;

  const page = (number: number): AuditEventPage => ({
    content: [{
      id: number + 1,
      eventType: 'EXPENSE_CREATED',
      aggregateType: 'EXPENSE',
      aggregateId: 9,
      actorUserId: 4,
      occurredAt: '2026-01-02T14:05:00Z',
      previousState: null,
      newState: { amount: 1000 }
    }],
    page: number,
    size: 25,
    totalElements: 50,
    totalPages: 2
  });

  function setup(returnValue = of(page(0)), selectedAccountId = 1): void {
    api = jasmine.createSpyObj<AuditApiService>('AuditApiService', ['list']);
    api.list.and.returnValue(returnValue);
    accountId = signal<number | null>(selectedAccountId);
    TestBed.configureTestingModule({
      imports: [AuditPageComponent],
      providers: [
        { provide: AccountStore, useValue: { selectedAccountId: accountId } },
        { provide: AuditApiService, useValue: api }
      ]
    });
    fixture = TestBed.createComponent(AuditPageComponent);
    fixture.detectChanges();
  }

  it('keeps the visible page while loading another page and performs one request per page change', () => {
    const first = new Subject<AuditEventPage>();
    const second = new Subject<AuditEventPage>();
    setup(first);
    expect(api.list).toHaveBeenCalledTimes(1);

    first.next(page(0));
    expect(fixture.componentInstance.page()?.page).toBe(0);

    api.list.and.returnValue(second);
    fixture.componentInstance.go(1);
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.page()?.page).toBe(0);
    expect(fixture.componentInstance.loading()).toBeTrue();

    second.next(page(1));
    fixture.detectChanges();
    expect(fixture.componentInstance.page()?.page).toBe(1);
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('applies independent optional filters, converts Bogota date/time, and resets only on apply', () => {
    setup();
    const component = fixture.componentInstance;
    component.draftEventType.set(' EXPENSE_CREATED ');
    component.draftAggregateType.set('EXPENSE');
    component.draftAggregateId.set('9');
    component.draftActorUserId.set('4');
    component.draftCorrelationId.set('corr-1');
    component.draftFromDate.set('02/01/2026');
    component.draftFromTime.set('09:05');
    component.draftToDate.set('03/01/2026');
    component.draftToTime.set('');

    component.go(1);
    component.applyFilters(new Event('submit'));
    const filters = api.list.calls.mostRecent().args[1];
    expect(filters).toEqual({
      eventType: 'EXPENSE_CREATED', aggregateType: 'EXPENSE', aggregateId: 9, actorUserId: 4,
      correlationId: 'corr-1', from: '2026-01-02T09:05:00-05:00', to: '2026-01-04T00:00:00-05:00',
      page: 0, size: 25
    });
  });

  it('clears all filters and resets pagination only when clearing', () => {
    setup();
    const component = fixture.componentInstance;
    component.draftEventType.set('EXPENSE_CREATED');
    component.draftFromDate.set('02/01/2026');
    component.go(1);
    component.clearFilters();

    expect(api.list.calls.mostRecent().args[1]).toEqual({ page: 0, size: 25 });
    expect(component.draftEventType()).toBe('');
    expect(component.draftFromDate()).toBe('');
  });

  it('renders dates in Bogota military format', () => {
    setup();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('02/01/2026 09:05');
  });

  it('rejects invalid dates, hours, IDs and inverted ranges without requesting', () => {
    setup();
    const component = fixture.componentInstance;
    const initialRequests = api.list.calls.count();

    component.draftFromDate.set('31/02/2026');
    component.applyFilters(new Event('submit'));
    expect(component.validationError()).toBe('Desde: usa una fecha real con formato dd/MM/yyyy.');

    component.draftFromDate.set('28/02/2026');
    component.draftFromTime.set('24:00');
    component.applyFilters(new Event('submit'));
    expect(component.validationError()).toBe('Desde: usa una hora válida con formato HH:mm.');

    component.draftFromTime.set('09:00');
    component.draftAggregateId.set('1.5');
    component.applyFilters(new Event('submit'));
    expect(component.validationError()).toBe('ID del agregado debe ser un entero positivo.');

    component.draftAggregateId.set('');
    component.draftToDate.set('27/02/2026');
    component.applyFilters(new Event('submit'));
    expect(component.validationError()).toBe('El rango de fechas es inválido: Desde debe ser anterior a Hasta.');
    expect(api.list).toHaveBeenCalledTimes(initialRequests);
  });

  it('clears the visible page and invalidates a pending request when the account changes', () => {
    const first = new Subject<AuditEventPage>();
    const second = new Subject<AuditEventPage>();
    setup(first);
    expect(api.list).toHaveBeenCalledOnceWith(1, { page: 0, size: 25 });

    accountId.set(2);
    fixture.detectChanges();
    api.list.and.returnValue(second);
    expect(api.list.calls.mostRecent().args[0]).toBe(2);
    expect(fixture.componentInstance.page()).toBeNull();

    first.next(page(0));
    expect(fixture.componentInstance.page()).toBeNull();
    second.next(page(0));
    expect(fixture.componentInstance.page()?.page).toBe(0);
  });

  it('retries the page whose request failed', () => {
    setup();
    const component = fixture.componentInstance;
    api.list.and.returnValue(throwError(() => new Error('network')));
    component.go(1);
    expect(component.error()).toBeTrue();
    expect(api.list.calls.mostRecent().args[1]).toEqual({ page: 1, size: 25 });

    api.list.and.returnValue(of(page(1)));
    component.reload();
    expect(api.list.calls.mostRecent().args[1]).toEqual({ page: 1, size: 25 });
    expect(component.page()?.page).toBe(1);
  });
});
