import { Component, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { ProjectsStore } from '../../core/projects/projects.store';
import { money } from '../../core/assets/assets.utils';

@Component({ selector: 'ef-project-detail', standalone: true, imports: [RouterLink], template: `
  <section class="page-shell" data-testid="project-detail">
    @if (store.selected(); as detail) { <a [routerLink]="['..']">← Proyectos</a><h1 class="page-title">{{ detail.project.name }}</h1><p class="page-subtitle">{{ detail.project.description || 'Seguimiento financiero del proyecto' }}</p>
      <div class="card-grid"><article class="panel"><h2>Previsto vigente</h2><strong>{{ money(detail.summary.current) }}</strong></article><article class="panel"><h2>Ejecutado</h2><strong>{{ money(detail.summary.executed) }}</strong></article><article class="panel"><h2>Pagado</h2><strong>{{ money(detail.summary.paid) }}</strong></article><article class="panel"><h2>Pendiente de pago</h2><strong>{{ money(detail.summary.pendingPayment) }}</strong></article><article class="panel"><h2>Comprometido</h2><strong>{{ money(detail.summary.committed) }}</strong></article><article class="panel"><h2>Saldo por comprometer</h2><strong>{{ money(detail.summary.balanceToCommit) }}</strong></article></div>
      <p class="meta">Capital de cuotas pagado: {{ money(detail.summary.capitalPaid) }} · pendiente: {{ money(detail.summary.capitalPending) }}</p>
      @if (detail.summary.overspent > 0) { <p class="error" role="alert">Existe sobreejecución por {{ money(detail.summary.overspent) }}.</p> }
    } @else { <p class="meta">Cargando proyecto…</p> }
  </section>
` })
export class ProjectsDetailComponent {
  protected readonly store = inject(ProjectsStore); private readonly route = inject(ActivatedRoute);
  protected readonly money = money;
  constructor() { effect(() => { const accountId = Number(this.route.parent?.snapshot.paramMap.get('accountId')); const projectId = Number(this.route.snapshot.paramMap.get('projectId')); if (accountId && projectId) untracked(() => this.store.open(accountId, projectId).pipe(take(1)).subscribe()); }); }
}
