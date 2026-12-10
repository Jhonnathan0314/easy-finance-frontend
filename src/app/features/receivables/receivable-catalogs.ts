import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { Option } from './movement-fields.component';

/** Participantes y medios de pago activos de la cuenta; si una carga falla, la lista queda vacía (el servidor valida igual). */
export function loadFormOptions(
  accountsApi: AccountsApiService,
  catalogsApi: CatalogsApiService,
  accountId: number
): Observable<{ participants: Option[]; paymentMethods: Option[] }> {
  return forkJoin({
    participants: accountsApi.listMembers(accountId).pipe(
      map((members) => members.filter((member) => member.status === 'ACTIVE').map((member) => ({ id: member.participantId, label: member.displayName || member.email }))),
      catchError(() => of([] as Option[]))
    ),
    paymentMethods: catalogsApi.listPaymentMethods(accountId, { status: 'ACTIVE', size: 100, sort: 'name,asc' }).pipe(
      map((page) => page.content.map((method) => ({ id: method.id, label: method.name }))),
      catchError(() => of([] as Option[]))
    )
  });
}
