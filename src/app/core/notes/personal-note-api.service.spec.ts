import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PersonalNoteApiService } from './personal-note-api.service';

describe('PersonalNoteApiService', () => {
  let service: PersonalNoteApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PersonalNoteApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('gets the personal note', () => {
    service.getNote().subscribe((note) => expect(note.content).toBe('hola'));

    const request = httpTesting.expectOne((req) => req.method === 'GET' && req.url.endsWith('/personal-note'));
    request.flush({ content: 'hola', updatedAt: null });
  });

  it('saves the personal note content', () => {
    service.saveNote('nota').subscribe();

    const request = httpTesting.expectOne((req) => req.method === 'PUT' && req.url.endsWith('/personal-note'));
    expect(request.request.body).toEqual({ content: 'nota' });
    request.flush({ content: 'nota', updatedAt: '2026-06-01T00:00:00Z' });
  });
});
