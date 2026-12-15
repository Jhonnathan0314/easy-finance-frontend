import { Component, input } from '@angular/core';

import { PeriodFlows } from '../../core/financial-flows/financial-flows.models';
import {
  NET_WORTH_SCOPE_LABEL,
  TOTAL_NET_WORTH_PENDING_TEXT,
  ASSET_DISPOSAL_PROCEEDS_NOTE,
  CAPITALIZED_INVESTMENT_NOTE,
  WITHHELD_INTEREST_NOTE,
  copText,
  explanationLabel
} from '../../core/financial-flows/financial-flows.utils';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';

/** Los tres bloques rotulados de EF-09 para un período (o el total del rango): consumo económico, flujo de caja y variación patrimonial financiera. */
@Component({
  selector: 'ef-period-flows',
  standalone: true,
  styles: [LIQUIDITY_STYLES],
  template: `
    @if (data(); as d) {
      <section class="panel stack" aria-labelledby="pf-consumption-title" data-testid="block-consumption">
        <h2 id="pf-consumption-title">Consumo económico</h2>
        <p class="hint">Lo que consumiste en el rango: gastos no financieros y costo financiero (intereses). El capital que amortizas no es consumo.</p>
        <dl class="summary">
          <div class="figure"><dt>Consumo no financiero</dt><dd data-testid="consumption-nonfinancial">{{ money(d.consumption.nonFinancial) }}</dd></div>
          <div class="figure"><dt>Costo financiero pagado</dt><dd data-testid="cost-paid">{{ money(d.consumption.financialCost.paid) }}</dd><small>Interés que salió de tu dinero.</small></div>
          <div class="figure"><dt>Costo financiero retenido</dt><dd data-testid="cost-withheld">{{ money(d.consumption.financialCost.withheld) }}</dd><small>Interés descontado antes de recibir el ingreso (sin movimiento de dinero).</small></div>
          @if (capitalized(d) != null) { <div class="figure"><dt>Inversión capitalizada en activos</dt><dd data-testid="capitalized-investment">{{ money(capitalized(d)) }}</dd><small>{{ capitalizedNote }}</small></div> }
          <div class="figure net"><dt>Consumo económico total</dt><dd data-testid="consumption-total">{{ money(d.consumption.total) }}</dd><small>No financiero + costo financiero pagado + retenido.</small></div>
          <div class="figure"><dt>Consumo monetario</dt><dd data-testid="consumption-monetary">{{ money(d.consumption.monetaryTotal) }}</dd><small>Total menos el costo retenido: lo que realmente salió.</small></div>
        </dl>

        <h3>Resultado económico (monetario)</h3>
        <dl class="summary">
          <div class="figure"><dt>Ingresos operativos</dt><dd data-testid="income-operating">{{ money(d.income.operating) }}</dd><small>Ingresos registrados (ya netos de lo retenido).</small></div>
          <div class="figure"><dt>Ingreso financiero</dt><dd data-testid="income-financial">{{ money(d.income.financial) }}</dd><small>Interés cobrado de dinero prestado.</small></div>
          @if (disposal(d) != null) { <div class="figure"><dt>Recibido por venta de activos</dt><dd data-testid="asset-disposal-proceeds">{{ money(disposal(d)) }}</dd><small>{{ disposalNote }}</small></div> }
          <div class="figure"><dt>Ingresos totales</dt><dd data-testid="income-total">{{ money(d.income.total) }}</dd></div>
          <div class="figure net"><dt>Resultado económico</dt><dd data-testid="economic-result" [class.neg]="d.economicResult < 0">{{ money(d.economicResult) }}</dd><small>Ingresos totales menos consumo monetario.</small></div>
        </dl>

        <section class="info stack" aria-labelledby="pf-nonmonetary-title" data-testid="block-nonmonetary">
          <h3 id="pf-nonmonetary-title">Efectos no monetarios (sin movimiento de dinero)</h3>
          <dl class="summary">
            <div class="figure"><dt>Interés retenido (informativo)</dt><dd data-testid="nonmonetary-interest">{{ money(d.nonMonetary.withheldInterestCost) }}</dd></div>
            <div class="figure"><dt>Capital retenido</dt><dd data-testid="nonmonetary-principal">{{ money(d.nonMonetary.withheldPrincipal) }}</dd><small>Baja la deuda sin pasar por tu caja.</small></div>
          </dl>
          <p data-testid="withheld-note">{{ withheldNote }}</p>
        </section>
      </section>

      <section class="panel stack" aria-labelledby="pf-cash-title" data-testid="block-cash">
        <h2 id="pf-cash-title">Flujo de caja por secciones</h2>
        @if (d.cash; as c) {
          <p class="hint">Solo eventos con fecha exacta posteriores a la apertura de la cuenta que los contiene. Moneda COP.</p>
          <div class="table-wrap">
            <table>
              <caption class="sr-only">Flujo de caja por secciones</caption>
              <thead><tr><th scope="col">Sección</th><th scope="col">Concepto</th><th scope="col" class="num">Importe</th></tr></thead>
              <tbody>
                <tr data-testid="cash-operating-in"><th scope="row" rowspan="2">Operativo</th><td>Entradas (ingresos)</td><td class="num">{{ money(c.operating.inflows) }}</td></tr>
                <tr data-testid="cash-operating-out"><td>Salidas (gastos)</td><td class="num">{{ money(c.operating.outflows) }}</td></tr>
                <tr data-testid="cash-loans"><th scope="row" rowspan="3">Financiación</th><td>Préstamos recibidos</td><td class="num">{{ money(c.financing.loanProceeds) }}</td></tr>
                <tr data-testid="cash-principal"><td>Capital pagado</td><td class="num">{{ money(c.financing.principalRepaid) }}</td></tr>
                <tr data-testid="cash-interest"><td>Interés pagado</td><td class="num">{{ money(c.financing.interestPaid) }}</td></tr>
                <tr data-testid="cash-lent"><th scope="row" rowspan="2">Préstamos otorgados</th><td>Dinero prestado (desembolsos)</td><td class="num">{{ money(c.lending.disbursed) }}</td></tr>
                <tr data-testid="cash-collected"><td>Cobros recibidos (capital)</td><td class="num">{{ money(c.lending.recovered) }}</td></tr>
                <tr data-testid="cash-financial-income"><th scope="row">Ingreso financiero</th><td>Interés cobrado</td><td class="num">{{ money(c.financialIncome) }}</td></tr>
                <tr data-testid="cash-transfers"><th scope="row">Transferencias netas</th><td>Entre cuentas propias y pagos de tarjeta</td><td class="num">{{ money(c.transfersNet) }}</td></tr>
                <tr data-testid="cash-net"><th scope="row">Variación de liquidez</th><td>Suma de las secciones</td><td class="num"><strong>{{ money(c.netLiquidityChange) }}</strong></td></tr>
                <tr data-testid="cash-card"><th scope="row">Pasivo de tarjetas</th><td>Cambio en la deuda de tarjetas (aparte)</td><td class="num">{{ money(c.cardLiabilityChange) }}</td></tr>
              </tbody>
            </table>
          </div>
        } @else {
          <p class="notice" role="note" data-testid="cash-unavailable">No hay flujo de caja: ninguna cuenta financiera tiene saldo de apertura. Registra las aperturas en Cuentas financieras para ver este bloque.</p>
        }
      </section>

      <section class="panel stack" aria-labelledby="pf-networth-title" data-testid="block-networth">
        <h2 id="pf-networth-title">Variación patrimonial financiera</h2>
        <p class="meta" data-testid="networth-scope">Alcance: <strong>{{ scopeLabel }}</strong> (liquidez + por cobrar − deudas − tarjetas). No es el patrimonio total.</p>
        <p class="meta" data-testid="total-networth-pending">{{ totalNetWorth() === null ? totalNetWorthPending : 'Patrimonio total: ' + money(totalNetWorth()) }}</p>

        <h3>Por flujos</h3>
        <dl class="summary">
          <div class="figure"><dt>Ingresos</dt><dd>{{ money(d.financialNetWorthChange.byFlows.incomes) }}</dd></div>
          <div class="figure"><dt>Consumo monetario</dt><dd>{{ money(d.financialNetWorthChange.byFlows.monetaryConsumption) }}</dd></div>
          <div class="figure"><dt>Capital retenido</dt><dd>{{ money(d.financialNetWorthChange.byFlows.withheldPrincipal) }}</dd></div>
          <div class="figure net"><dt>Variación por flujos</dt><dd data-testid="byflows-total" [class.neg]="d.financialNetWorthChange.byFlows.total < 0">{{ money(d.financialNetWorthChange.byFlows.total) }}</dd><small>Resultado económico + capital retenido.</small></div>
        </dl>

        <h3>Por saldos</h3>
        @if (d.financialNetWorthChange.bySnapshots; as s) {
          <dl class="summary">
            <div class="figure"><dt>Posición financiera inicial</dt><dd data-testid="snapshot-start">{{ money(s.start) }}</dd></div>
            <div class="figure"><dt>Posición financiera final</dt><dd data-testid="snapshot-end">{{ money(s.end) }}</dd></div>
            <div class="figure net"><dt>Variación por saldos</dt><dd data-testid="snapshot-delta" [class.neg]="s.delta < 0">{{ money(s.delta) }}</dd></div>
          </dl>
        } @else {
          <p class="notice" role="note" data-testid="snapshot-unavailable">La variación por saldos no está disponible: falta el saldo de apertura al inicio del rango o se filtró por participante.</p>
        }

        @if (d.financialNetWorthChange.bySnapshots) {
          <div class="figure" data-testid="networth-difference">
            <strong>Diferencia (saldos − flujos): {{ money(d.financialNetWorthChange.difference) }}</strong>
            @if (d.financialNetWorthChange.explanations.length) {
              <ul>
                @for (item of d.financialNetWorthChange.explanations; track item.code) {
                  <li [attr.data-testid]="'explanation-' + item.code">{{ explanation(item) }}: {{ money(item.amount) }}</li>
                }
              </ul>
            }
            <p class="hint" data-testid="networth-unexplained">Sin explicar: {{ money(d.financialNetWorthChange.unexplained) }}. Puede deberse al saldo pendiente de deudas que no coincide con sus pagos; no se hacen ajustes automáticos.</p>
          </div>
        }
      </section>
    }
  `
})
export class PeriodFlowsComponent {
  readonly data = input.required<PeriodFlows>();
  readonly totalNetWorth = input<number | null>(null);

  protected readonly withheldNote = WITHHELD_INTEREST_NOTE;
  protected readonly capitalizedNote = CAPITALIZED_INVESTMENT_NOTE;
  protected readonly disposalNote = ASSET_DISPOSAL_PROCEEDS_NOTE;
  /** EF-12 aditivos: solo se muestran si el backend los envía (presencia, no valor). */
  protected capitalized(d: PeriodFlows): number | null {
    return d.capitalizedInvestment ?? d.consumption.capitalizedInvestment ?? null;
  }
  protected disposal(d: PeriodFlows): number | null {
    return d.assetDisposalProceeds ?? d.income.assetDisposalProceeds ?? null;
  }
  protected readonly scopeLabel = NET_WORTH_SCOPE_LABEL;
  protected readonly totalNetWorthPending = TOTAL_NET_WORTH_PENDING_TEXT;
  protected readonly money = copText;
  protected readonly explanation = explanationLabel;
}
