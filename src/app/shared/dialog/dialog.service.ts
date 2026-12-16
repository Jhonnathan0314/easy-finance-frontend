import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acción destructiva o irreversible: botón rojo y foco inicial en «Cancelar». */
  destructive?: boolean;
  /** Tercera opción explícita (solo con `choose`): Escape, el fondo y el botón de cancelar abortan siempre. */
  alternateLabel?: string;
  /** Solo informa (ayuda): sin botón de cancelar; Escape y el fondo también cierran. */
  infoOnly?: boolean;
}

export type ChoiceResult = 'confirm' | 'alternate' | 'dismiss';

export interface PromptOptions {
  title: string;
  message?: string;
  label: string;
  initialValue?: string;
  inputType?: 'text' | 'number';
  required?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Devuelve un texto de error en español, o `null` si el valor es válido. */
  validate?: (value: string) => string | null;
}

export interface DialogRequest {
  kind: 'confirm' | 'prompt';
  options: ConfirmOptions & Partial<PromptOptions> & { title: string };
  resolve: (value: boolean | string | null) => void;
}

/**
 * Diálogos de confirmación y de captura de un dato, en lugar de `window.confirm` / `window.prompt`.
 * Devuelven una promesa: `true`/texto al aceptar, `false`/`null` al cancelar, con Escape o al pulsar fuera.
 * Los diálogos se atienden de a uno; los demás esperan en cola.
 */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly queue: DialogRequest[] = [];
  readonly current = signal<DialogRequest | null>(null);

  confirm(options: ConfirmOptions): Promise<boolean> {
    return this.enqueue('confirm', options) as Promise<boolean>;
  }

  /**
   * Como `confirm`, pero con una segunda opción afirmativa (`alternateLabel`). Cerrar con Escape, pulsar fuera
   * o «cancelar» devuelve `'dismiss'`, que nunca debe interpretarse como ninguna de las dos opciones.
   */
  async choose(options: ConfirmOptions & { alternateLabel: string }): Promise<ChoiceResult> {
    const value = await this.enqueue('confirm', options);
    return value === true ? 'confirm' : value === 'alternate' ? 'alternate' : 'dismiss';
  }

  /** Ventana informativa con un único botón de cierre («Entendido» por defecto). */
  async inform(options: { title: string; message: string; closeLabel?: string }): Promise<void> {
    await this.enqueue('confirm', { title: options.title, message: options.message, confirmLabel: options.closeLabel ?? 'Entendido', infoOnly: true });
  }

  prompt(options: PromptOptions): Promise<string | null> {
    return this.enqueue('prompt', options) as Promise<string | null>;
  }

  /** Lo llama el host al cerrar; resuelve una sola vez y pasa al siguiente de la cola. */
  settle(request: DialogRequest, value: boolean | string | null): void {
    if (this.current() !== request) {
      return;
    }
    this.current.set(null);
    request.resolve(value);
    const next = this.queue.shift();
    if (next) {
      this.current.set(next);
    }
  }

  private enqueue(kind: DialogRequest['kind'], options: DialogRequest['options']): Promise<boolean | string | null> {
    return new Promise((resolve) => {
      const request: DialogRequest = { kind, options, resolve };
      if (this.current()) {
        this.queue.push(request);
      } else {
        this.current.set(request);
      }
    });
  }
}
