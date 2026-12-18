import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { ExportsApiService } from '../../core/exports/exports-api.service';
import { BackupStatus, DownloadedFile } from '../../core/exports/exports.models';
import { AccountStore } from '../../core/state/account.store';
import { AccountResponseDto } from '../../shared/models';
import { ExportsPageComponent } from './exports-page.component';

const account = (role: AccountResponseDto['currentUserRole'] = 'ACCOUNT_ADMIN'): AccountResponseDto => ({
  id: 1,
  name: 'Casa',
  description: null,
  status: 'ACTIVE',
  currentUserRole: role,
  createdAt: '',
  updatedAt: ''
});

describe('ExportsPageComponent', () => {
  let api: jasmine.SpyObj<ExportsApiService>;
  let fixture: ComponentFixture<ExportsPageComponent>;
  let saved: string[];

  function setup(status: BackupStatus | 'error', role: AccountResponseDto['currentUserRole'] = 'ACCOUNT_ADMIN'): void {
    api = jasmine.createSpyObj<ExportsApiService>('ExportsApiService', ['financialReport', 'backupStatus', 'backupDownload']);
    api.backupStatus.and.returnValue(status === 'error' ? throwError(() => ({ status: 403 })) : of(status));
    api.financialReport.and.returnValue(of({ blob: new Blob(['x']), filename: 'informe-servidor.xlsx' }));
    api.backupDownload.and.returnValue(of({ blob: new Blob(['z']), filename: 'respaldo-servidor.zip' }));
    TestBed.configureTestingModule({
      imports: [ExportsPageComponent],
      providers: [
        { provide: ExportsApiService, useValue: api },
        { provide: AccountStore, useValue: { selectedAccount: signal(account(role)), selectedAccountId: signal(1) } }
      ]
    });
    fixture = TestBed.createComponent(ExportsPageComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const byId = <T extends HTMLElement>(id: string) => el().querySelector(`[data-testid="${id}"]`) as T | null;

  function type(id: string, value: string): void {
    const input = byId<HTMLInputElement>(id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function chooseRange(): void {
    const radio = el().querySelector<HTMLInputElement>('input[value="range"]') as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    saved = [];
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
  });

  it('muestra exactamente dos tarjetas con su texto y formato cuando el respaldo está autorizado', () => {
    setup({ enabled: true, authorized: true, reason: null });
    expect(el().querySelectorAll('.export-card').length).toBe(2);
    const text = el().textContent!;
    expect(text).toContain('Respaldo completo');
    expect(text).toContain('Formato: ZIP');
    expect(text).toContain('información financiera y personal sensible');
    expect(text).toContain('Informe financiero general');
    expect(text).toContain('Formato: XLSX');
    expect(text).not.toContain('compatibles con las plantillas');
  });

  it('oculta la tarjeta de respaldo si no está autorizado, está deshabilitado o falla el estado', () => {
    for (const status of [{ enabled: true, authorized: false, reason: 'x' }, { enabled: false, authorized: true, reason: 'off' }, 'error' as const]) {
      TestBed.resetTestingModule();
      setup(status);
      expect(byId('backup-card')).toBeNull();
      expect(el().querySelectorAll('.export-card').length).toBe(1);
      expect(el().textContent).not.toContain('off');
    }
  });

  it('descarga el informe de todo el histórico con el nombre del servidor', () => {
    setup({ enabled: false, authorized: false, reason: null });
    byId('report-download')!.click();
    expect(api.financialReport).toHaveBeenCalledWith(1, null, null);
    expect(saved).toEqual(['informe-servidor.xlsx']);
  });

  it('envía el rango de fechas y valida desde ≤ hasta', () => {
    setup({ enabled: false, authorized: false, reason: null });
    chooseRange();
    expect(byId('range-error')!.textContent).toContain('al menos una fecha');
    type('from', '2026-07-01');
    type('to', '2026-06-01');
    expect(byId('range-error')!.textContent).toContain('no puede ser posterior');
    expect(byId<HTMLButtonElement>('report-download')!.disabled).toBeTrue();

    type('to', '2026-12-31');
    expect(byId('range-error')).toBeNull();
    byId('report-download')!.click();
    expect(api.financialReport).toHaveBeenCalledWith(1, '2026-07-01', '2026-12-31');
  });

  it('un miembro ve el informe deshabilitado con explicación', () => {
    setup({ enabled: false, authorized: false, reason: null }, 'ACCOUNT_MEMBER');
    expect(byId('report-admin-note')).not.toBeNull();
    expect(byId<HTMLButtonElement>('report-download')!.disabled).toBeTrue();
  });

  it('muestra error del informe sin afectar el respaldo', () => {
    setup({ enabled: true, authorized: true, reason: null });
    api.financialReport.and.returnValue(throwError(() => ({ status: 403 })));
    byId('report-download')!.click();
    fixture.detectChanges();
    expect(byId('report-error')!.textContent).toContain('administradores');
    expect(byId<HTMLButtonElement>('backup-download')!.disabled).toBeFalse();
  });

  it('respaldo: indica progreso, deshabilita solo su opción y guarda el zip', () => {
    setup({ enabled: true, authorized: true, reason: null });
    const pending = new Subject<DownloadedFile>();
    api.backupDownload.and.returnValue(pending as Observable<DownloadedFile>);
    byId('backup-download')!.click();
    fixture.detectChanges();
    expect(el().textContent).toContain('Preparando respaldo, puede tardar varios minutos');
    expect(byId<HTMLButtonElement>('backup-download')!.disabled).toBeTrue();
    expect(byId<HTMLButtonElement>('report-download')!.disabled).toBeFalse();

    pending.next({ blob: new Blob(['z']), filename: 'respaldo-servidor.zip' });
    pending.complete();
    fixture.detectChanges();
    expect(saved).toEqual(['respaldo-servidor.zip']);
    expect(byId<HTMLButtonElement>('backup-download')!.disabled).toBeFalse();
  });

  it('respaldo: mapea 403, 409 y 429 a mensajes en español', () => {
    setup({ enabled: true, authorized: true, reason: null });
    const expected: Record<number, string> = { 403: 'No tienes autorización', 409: 'Ya hay un respaldo', 429: 'demasiados respaldos' };

    for (const status of [403, 409, 429]) {
      api.backupDownload.and.returnValue(throwError(() => ({ status })));
      byId('backup-download')!.click();
      fixture.detectChanges();
      expect(byId('backup-error')!.textContent).toContain(expected[status]);
    }
  });
});
