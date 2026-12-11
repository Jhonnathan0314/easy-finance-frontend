import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { PeriodStore } from '../periods/period.store';
import { AccountStore } from '../state/account.store';

export const accountRouteGuard: CanActivateFn = (route) => {
  const accountStore = inject(AccountStore);
  const periodStore = inject(PeriodStore);
  const router = inject(Router);
  const accountId = Number(route.paramMap.get('accountId'));

  if (!Number.isFinite(accountId)) {
    return router.createUrlTree(['/app/accounts']);
  }

  return accountStore.selectAccountById(accountId).pipe(
    // EF-07: la configuración de ciclos se carga antes de montar la pantalla (nunca bloquea: ante error, calendario).
    switchMap((account) =>
      account ? periodStore.ensureLoaded(accountId).pipe(map(() => account)) : of(account)
    ),
    map((account) => (account ? true : router.createUrlTree(['/app/accounts']))),
    catchError(() => of(router.createUrlTree(['/app/accounts'])))
  );
};
