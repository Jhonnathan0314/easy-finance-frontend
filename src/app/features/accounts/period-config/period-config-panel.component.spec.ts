import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountStore } from '../../../core/state/account.store';
import { PeriodConfigPanelComponent } from './period-config-panel.component';

describe('PeriodConfigPanelComponent', () => {
  const base = 'http://localhost:8080/api/v1/accounts/1';
  let httpTesting: HttpTestingController;
  let fixture: ComponentFixture<PeriodConfigPanelComponent>;
  let component: PeriodConfigPanelComponent;

  function setup(role: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER', config: object = { accountId: 1, mode: 'CALENDAR_MONTH', configs: [] }): void {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
    TestBed.configureTestingModule({
      imports: [PeriodConfigPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccount: signal({ id: 1, name: 'Casa', status: 'ACTIVE', currentUserRole: role })
          }
        }
      ]
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PeriodConfigPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    httpTesting.expectOne(`${base}/period-config`).flush(config);
    fixture.detectChanges();
  }

  afterEach(() => {
    jasmine.clock().uninstall();
    httpTesting.verify();
    TestBed.resetTestingModule();
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function fill(day: number, year: number, month: number): void {
    component.form.setValue({ cycleStartDay: day, effectiveYear: year, effectiveMonth: month });
    fixture.detectChanges();
  }

  it('lets the ADMIN edit and previews the next 3 cycles including the transition', () => {
    setup('ACCOUNT_ADMIN');
    fill(15, 2027, 1);

    const items = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.pc-preview li')).map((li) => li.textContent);
    expect(items.length).toBe(3);
    expect(items[0]).toContain('Diciembre 2026 (1 dic – 14 dic)');
    expect(items[0]).toContain('Transición');
    expect(items[1]).toContain('Enero 2027 (15 dic – 14 ene)');
    expect(items[2]).toContain('Febrero 2027 (15 ene – 14 feb)');
    expect(fixture.nativeElement.querySelector('form.pc-form')).not.toBeNull();
  });

  it('shows read-only information for members', () => {
    setup('ACCOUNT_MEMBER', {
      accountId: 1,
      configs: [],
      pendingConfig: { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }
    });

    expect(fixture.nativeElement.querySelector('form.pc-form')).toBeNull();
    expect(text()).toContain('Solo lectura');
    expect(text()).toContain('Vigencia pendiente: día 15 desde Enero 2027');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.pc-preview li').length).toBe(3);
  });

  it('rejects a vigencia that is not after the current cycle without calling the API', () => {
    setup('ACCOUNT_ADMIN');
    fill(15, 2026, 12);

    component.save();
    fixture.detectChanges();

    expect(text()).toContain('posterior al ciclo en curso');
    httpTesting.expectNone(`${base}/period-config`);
  });

  it('rejects an invalid start day locally', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 31, effectiveYear: 2027, effectiveMonth: 1 });

    component.save();

    expect(component.formError()).toBe('El día de inicio debe estar entre 1 y 28.');
  });

  it('saves with PUT, reloads and reports that budgets were not modified', () => {
    setup('ACCOUNT_ADMIN');
    fill(15, 2027, 1);

    component.save();
    const put = httpTesting.expectOne(`${base}/period-config`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 });
    put.flush({});
    httpTesting.expectOne(`${base}/period-config`).flush({
      accountId: 1,
      mode: 'FINANCIAL_CYCLE',
      configs: [{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }]
    });
    fixture.detectChanges();

    expect(text()).toContain('Los presupuestos existentes no se modificaron');
    expect(text()).toContain('Historial de vigencias');
  });

  it('maps API errors by code', () => {
    const cases: [string, string][] = [
      ['PERIOD_CONFIG_EFFECTIVE_IN_PAST', 'posterior al ciclo en curso'],
      ['PERIOD_CONFIG_INVALID_DAY', 'entre 1 y 28']
    ];

    for (const [code, expected] of cases) {
      TestBed.resetTestingModule();
      setup('ACCOUNT_ADMIN');
      fill(15, 2027, 1);
      component.save();
      httpTesting.expectOne(`${base}/period-config`).flush({ code, message: 'english message' }, { status: 422, statusText: 'x' });
      fixture.detectChanges();

      expect(text()).toContain(expected);
      expect(text()).not.toContain('english message');
      jasmine.clock().uninstall();
    }
  });

  it('shows the read-only adaptation proposal using GET and offers no write button', () => {
    setup('ACCOUNT_ADMIN');
    fill(15, 2027, 1);

    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(buttons).toContain('Ver propuesta de adaptación de presupuestos');
    expect(buttons.some((label) => /aplicar|adaptar|guardar presupuesto/i.test(label ?? ''))).toBeFalse();

    component.loadProposal();
    const request = httpTesting.expectOne(
      `${base}/budgets/cycle-adaptation-proposal?cycleStartDay=15&effectiveYear=2027&effectiveMonth=1`
    );
    expect(request.request.method).toBe('GET');
    request.flush([
      {
        budgetId: 7,
        year: 2027,
        month: 1,
        currentStart: '2027-01-01',
        currentEnd: '2027-01-31',
        proposedStart: '2026-12-15',
        proposedEnd: '2027-01-14',
        hasExecution: false,
        hasManualSubBudgets: false,
        plannedTotal: 500000,
        suggestedAction: 'REPLACE_EMPTY',
        conflicts: []
      }
    ]);
    fixture.detectChanges();

    expect(text()).toContain('Reemplazar (presupuesto vacío)');
    expect(text()).toContain('2026-12-15 → 2027-01-14');
  });
});
