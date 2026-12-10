import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { PersonalNoteResponseDto, SavePersonalNoteRequest } from '../../shared/models';
import { ApiClient } from '../http/api-client';

@Injectable({ providedIn: 'root' })
export class PersonalNoteApiService {
  private readonly api = inject(ApiClient);

  getNote(): Observable<PersonalNoteResponseDto> {
    return this.api.get<PersonalNoteResponseDto>('/personal-note');
  }

  saveNote(content: string): Observable<PersonalNoteResponseDto> {
    return this.api.put<PersonalNoteResponseDto, SavePersonalNoteRequest>('/personal-note', { content });
  }
}
