import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AccountStore } from '../../core/state/account.store';
import { ProjectsStore } from '../../core/projects/projects.store';
import { money } from '../../core/assets/assets.utils';
import { labelFor } from '../../shared/labels/labels';

@Component({
  selector: 'ef-projects-page', standalone: true, imports: [RouterLink],
  template: `
    <section class="page-shell" aria-labelledby="projects-title" data-testid="projects-page">
      <header><h1 id="projects-title" class="page-title">Proyectos</h1><p class="page-subtitle">Planifica presupuesto, gastos asignados y compromisos sin duplicar tu contabilidad.</p></header>
      @if (message()) { <p class="ef-alert success" role="status">{{ message() }}</p> }
      <section class="panel ef-section" aria-label="Nuevo proyecto">
        <h2>Nuevo proyecto</h2>
        <form (submit)="create($event)" class="ef-form">
          <label class="field"><span>Nombre</span><input required name="name" data-testid="project-name"></label>
          <label class="field"><span>Descripción</span><input name="description"></label>
          <div class="ef-form-actions"><button class="button btn-success" type="submit" [disabled]="store.loading()">Crear proyecto</button></div>
        </form>
      </section>
      @if (store.error()) { <p class="ef-alert error" role="alert">No se pudieron cargar los proyectos. Intenta nuevamente.</p> }
      @if (store.loading() && store.projects().length === 0) { <p class="ef-meta">Cargando proyectos…</p> }
      @if (!store.loading() && !store.error() && store.projects().length === 0) { <section class="panel"><h2>Aún no hay proyectos</h2><p class="ef-meta">Crea un proyecto para controlar su presupuesto sin crear gastos paralelos.</p></section> }
      @if (store.projects().length > 0) {
        <div class="ef-table-wrap"><table class="ef-table" data-testid="projects-table"><thead><tr><th>Proyecto</th><th>Estado</th><th>Fechas</th><th class="num">Ejecutado</th><th class="num">Comprometido</th><th class="num">Saldo por comprometer</th></tr></thead>
          <tbody>@for (p of store.projects(); track p.id) { <tr><th><a [routerLink]="[p.id]">{{ p.name }}</a></th><td>{{ labelFor('projectState', p.state) }}</td><td>{{ p.plannedStartDate || 'Sin información' }} → {{ p.plannedEndDate || 'Sin información' }}</td><td class="num">Sin información</td><td class="num">Sin información</td><td class="num">Sin información</td></tr>}</tbody>
        </table></div>
      }
    </section>
  `
})
export class ProjectsPageComponent {
  protected readonly labelFor = labelFor;
  protected readonly store = inject(ProjectsStore);
  private readonly accountStore = inject(AccountStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly message = signal<string | null>(null);
  protected readonly money = money;
  constructor() { effect(() => { const id = this.accountStore.selectedAccountId(); if (id) untracked(() => this.store.load(id).pipe(take(1)).subscribe()); }); }
  create(event: Event): void {
    event.preventDefault(); const form = event.target as HTMLFormElement; const data = new FormData(form); const id = this.accountId();
    if (!id) return;
    this.store.create(id, { name: String(data.get('name') ?? ''), description: String(data.get('description') ?? ''), scope: 'FAMILY', idempotencyKey: `project-${Date.now()}-${Math.random().toString(36).slice(2)}` }).pipe(take(1)).subscribe({ next: (p) => { this.message.set(`Proyecto «${p.name}» creado.`); form.reset(); }, error: () => this.message.set('No se pudo crear el proyecto.') });
  }
}
