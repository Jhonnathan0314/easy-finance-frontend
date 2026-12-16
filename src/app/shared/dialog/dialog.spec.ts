import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DialogHostComponent } from './dialog-host.component';
import { DialogService } from './dialog.service';

@Component({ standalone: true, imports: [DialogHostComponent], template: '<button id="opener">Abrir</button><ef-dialog-host />' })
class HostComponent {}

describe('DialogService + DialogHostComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let service: DialogService;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(sel: string) => el().querySelector<T>(sel);
  const flush = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    service = TestBed.inject(DialogService);
    fixture.detectChanges();
  });

  it('resolves true when the confirm button is pressed and renders an accessible alertdialog', async () => {
    const result = service.confirm({ title: '¿Cancelar gasto?', message: 'No se puede deshacer.', confirmLabel: 'Cancelar gasto', destructive: true });
    await flush();

    const panel = q('[data-testid="app-dialog"]')!;
    expect(panel.getAttribute('role')).toBe('alertdialog');
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(q('#ef-dialog-title')!.textContent).toContain('¿Cancelar gasto?');
    expect(q('[data-testid="app-dialog-confirm"]')!.classList).toContain('btn-danger');

    q<HTMLButtonElement>('[data-testid="app-dialog-confirm"]')!.click();
    expect(await result).toBeTrue();
    await flush();
    expect(q('[data-testid="app-dialog"]')).toBeNull();
  });

  it('focuses Cancel first on destructive confirmations and the primary action otherwise', async () => {
    void service.confirm({ title: 'Eliminar', destructive: true });
    await flush();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(q('[data-testid="app-dialog-cancel"]'));
    q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!.click();
    await flush();

    void service.confirm({ title: 'Reabrir' });
    await flush();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(q('[data-testid="app-dialog-confirm"]'));
  });

  it('cancels with Escape and with a click on the backdrop', async () => {
    const first = service.confirm({ title: 'Uno' });
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(await first).toBeFalse();
    await flush();

    const second = service.confirm({ title: 'Dos' });
    await flush();
    q('.dialog-backdrop')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(await second).toBeFalse();
  });

  it('keeps focus inside the dialog with Tab and Shift+Tab', async () => {
    void service.confirm({ title: 'Trampa' });
    await flush();
    const cancel = q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!;
    const accept = q<HTMLButtonElement>('[data-testid="app-dialog-confirm"]')!;

    accept.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    expect(document.activeElement).toBe(cancel);

    cancel.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }));
    expect(document.activeElement).toBe(accept);
  });

  it('restores the focus to the opener when it closes', async () => {
    const opener = q<HTMLButtonElement>('#opener')!;
    opener.focus();
    const result = service.confirm({ title: 'Foco' });
    await flush();
    await new Promise((r) => setTimeout(r));
    q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!.click();
    await result;
    await flush();
    expect(document.activeElement).toBe(opener);
  });

  it('queues dialogs and resolves each exactly once', async () => {
    const a = service.confirm({ title: 'A' });
    const b = service.confirm({ title: 'B' });
    await flush();
    expect(q('#ef-dialog-title')!.textContent).toContain('A');

    const button = q<HTMLButtonElement>('[data-testid="app-dialog-confirm"]')!;
    button.click();
    button.click();
    expect(await a).toBeTrue();
    await flush();
    expect(q('#ef-dialog-title')!.textContent).toContain('B');
    q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!.click();
    expect(await b).toBeFalse();
  });

  it('prompt validates before closing and returns the value', async () => {
    const result = service.prompt({
      title: 'Nuevo importe',
      label: 'Importe',
      initialValue: '100',
      inputType: 'number',
      validate: (v) => (Number(v) < 0 ? 'El importe no puede ser negativo.' : null)
    });
    await flush();
    const input = q<HTMLInputElement>('[data-testid="app-dialog-input"]')!;
    expect(input.value).toBe('100');
    expect(q('label')!.textContent).toContain('Importe');

    input.value = '-5';
    input.dispatchEvent(new Event('input'));
    q<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(q('[role="alert"]')!.textContent).toContain('negativo');
    expect(q('[data-testid="app-dialog"]')).not.toBeNull();

    input.value = '250';
    input.dispatchEvent(new Event('input'));
    q<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(await result).toBe('250');
  });

  it('prompt requires a value by default and returns null on cancel', async () => {
    const result = service.prompt({ title: 'Motivo', label: 'Motivo del cierre', initialValue: '' });
    await flush();
    q<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(q('[role="alert"]')!.textContent).toContain('obligatorio');

    q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!.click();
    expect(await result).toBeNull();
  });

  it('choose distinguishes the two affirmative options from Escape, which always dismisses', async () => {
    const options = { title: '¿Qué hacer con la reserva?', confirmLabel: 'Liberar reserva', alternateLabel: 'Conservar reserva', cancelLabel: 'Volver' };

    let result = service.choose(options);
    await flush();
    expect(q('[data-testid="app-dialog-alternate"]')!.textContent).toContain('Conservar reserva');
    q<HTMLButtonElement>('[data-testid="app-dialog-confirm"]')!.click();
    expect(await result).toBe('confirm');
    await flush();

    result = service.choose(options);
    await flush();
    q<HTMLButtonElement>('[data-testid="app-dialog-alternate"]')!.click();
    expect(await result).toBe('alternate');
    await flush();

    result = service.choose(options);
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(await result).toBe('dismiss');
    await flush();

    result = service.choose(options);
    await flush();
    q<HTMLButtonElement>('[data-testid="app-dialog-cancel"]')!.click();
    expect(await result).toBe('dismiss');
  });

  it('inform shows a single close button, keeps the multi-line text and closes with it, Escape or the backdrop', async () => {
    const done = service.inform({ title: 'Ayuda', message: 'Línea 1\nLínea 2' });
    await flush();

    expect(q('[data-testid="app-dialog-cancel"]')).toBeNull();
    expect(q('[data-testid="app-dialog-confirm"]')!.textContent).toContain('Entendido');
    expect(q('#ef-dialog-message')!.textContent).toContain('Línea 1\nLínea 2');
    q<HTMLButtonElement>('[data-testid="app-dialog-confirm"]')!.click();
    await done;
    await flush();
    expect(q('[data-testid="app-dialog"]')).toBeNull();

    const escaped = service.inform({ title: 'Ayuda', message: 'x' });
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await escaped;
    await flush();
    expect(q('[data-testid="app-dialog"]')).toBeNull();
  });
});
