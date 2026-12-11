import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { PeriodStore } from '../periods/period.store';
import { AccountStore } from '../state/account.store';
import { accountRouteGuard } from './account-route.guard';

describe('accountRouteGuard', () => {
  it('allows access when the route account belongs to the user', (done) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PeriodStore,
          useValue: { ensureLoaded: jasmine.createSpy('ensureLoaded').and.returnValue(of({})) }
        },
        {
          provide: AccountStore,
          useValue: {
            selectAccountById: jasmine.createSpy('selectAccountById').and.returnValue(of({ id: 7 }))
          }
        }
      ]
    });

    const route = {
      paramMap: {
        get: () => '7'
      }
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => accountRouteGuard(route, {} as never));

    (result as Observable<boolean>).subscribe((value) => {
      expect(value).toBeTrue();
      done();
    });
  });

  it('redirects to accounts when the route account does not belong to the user', (done) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PeriodStore,
          useValue: { ensureLoaded: jasmine.createSpy('ensureLoaded').and.returnValue(of({})) }
        },
        {
          provide: AccountStore,
          useValue: {
            selectAccountById: jasmine.createSpy('selectAccountById').and.returnValue(of(null))
          }
        }
      ]
    });

    const route = {
      paramMap: {
        get: () => '99'
      }
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => accountRouteGuard(route, {} as never));
    const router = TestBed.inject(Router);

    (result as Observable<UrlTree>).subscribe((value: UrlTree) => {
      expect(router.serializeUrl(value as UrlTree)).toBe('/app/accounts');
      done();
    });
  });

  it('loads the period configuration of the account before activating the route (EF-07)', (done) => {
    const ensureLoaded = jasmine.createSpy('ensureLoaded').and.returnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PeriodStore, useValue: { ensureLoaded } },
        { provide: AccountStore, useValue: { selectAccountById: () => of({ id: 7 }) } }
      ]
    });
    const route = { paramMap: { get: () => '7' } } as unknown as ActivatedRouteSnapshot;

    (TestBed.runInInjectionContext(() => accountRouteGuard(route, {} as never)) as Observable<boolean>).subscribe((value) => {
      expect(value).toBeTrue();
      expect(ensureLoaded).toHaveBeenCalledWith(7);
      done();
    });
  });
});
