import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { PersonalNoteApiService } from '../../core/notes/personal-note-api.service';
import { PersonalNoteComponent } from './personal-note.component';

describe('PersonalNoteComponent', () => {
  function configure(saveNote = jasmine.createSpy('saveNote').and.callFake((content: string) => of({ content, updatedAt: '2026-06-01T00:00:00Z' }))) {
    TestBed.configureTestingModule({
      imports: [PersonalNoteComponent],
      providers: [
        {
          provide: PersonalNoteApiService,
          useValue: { getNote: () => of({ content: 'inicial', updatedAt: null }), saveNote }
        }
      ]
    });
    const fixture: ComponentFixture<PersonalNoteComponent> = TestBed.createComponent(PersonalNoteComponent);
    fixture.detectChanges();
    return { fixture, saveNote };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('loads the saved note and keeps save disabled until it changes', () => {
    const { fixture } = configure();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const save = fixture.nativeElement.querySelector('.btn-success') as HTMLButtonElement;

    expect(textarea.value).toBe('inicial');
    expect(save.disabled).toBeTrue();
  });

  it('saves edited content', () => {
    const { fixture, saveNote } = configure();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;

    textarea.value = 'presté 50.000';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.btn-success') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(saveNote).toHaveBeenCalledWith('presté 50.000');
    expect(fixture.componentInstance.dirty()).toBeFalse();
  });

  it('shows an error when saving fails and keeps the draft', () => {
    const { fixture } = configure(jasmine.createSpy('saveNote').and.returnValue(throwError(() => new Error('boom'))));

    fixture.componentInstance.draft.set('cambio');
    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(fixture.componentInstance.errorMessage()).toContain('No se pudo guardar');
    expect(fixture.componentInstance.dirty()).toBeTrue();
  });
});
