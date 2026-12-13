import { Injectable } from '@angular/core';

/** Keeps a key alive across transport errors so a retry represents the same user intent. */
@Injectable({ providedIn: 'root' })
export class IdempotencyKeyService {
  private readonly pending = new Map<string, string>();

  key(scope: string, payload: unknown): string {
    const identity = `${scope}|${stableJson(payload)}`;
    const current = this.pending.get(identity);
    if (current) return current;
    const generated = `ef15-${Date.now()}-${Math.random().toString(36).slice(2)}-${this.pending.size}`;
    this.pending.set(identity, generated);
    return generated;
  }

  complete(scope: string, payload: unknown): void {
    this.pending.delete(`${scope}|${stableJson(payload)}`);
  }
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(',')}}`;
}
