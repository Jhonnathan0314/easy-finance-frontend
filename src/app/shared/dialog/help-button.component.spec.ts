import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DialogService } from './dialog.service';
import { HelpButtonComponent } from './help-button.component';

@Component({ standalone: true, imports: [HelpButtonComponent], template: '<ef-help-button title="Cómo leerlo" message="Explicación breve." />' })
class HostComponent {}

describe('HelpButtonComponent', () => {
  it('is an accessible button that opens the info dialog with its title and message', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const informed = spyOn(TestBed.inject(DialogService), 'inform').and.resolveTo();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="help-button"]')!;

    expect(button.getAttribute('aria-label')).toBe('Ayuda: Cómo leerlo');
    expect(button.type).toBe('button');
    button.click();

    expect(informed).toHaveBeenCalledOnceWith({ title: 'Cómo leerlo', message: 'Explicación breve.' });
  });
});
