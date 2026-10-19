export interface PersonalNoteResponse {
  content: string;
  updatedAt: string | null;
}

export interface SavePersonalNoteRequest {
  content: string;
}

export type PersonalNoteResponseDto = PersonalNoteResponse;
