import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';

import { AuthStore } from '../auth/auth.store';
import { AccountStore } from '../state/account.store';
import { GlobalErrorStore } from '../state/global-error.store';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let authStore: jasmine.SpyObj<Pick<AuthStore, 'clearSession' | 'refreshAccessToken'>> & { token: ReturnType<typeof signal<string | null>>; authError: ReturnType<typeof signal<unknown>> };

  beforeEach(() => {
    // The interceptor reads the session token to decide whether a refresh can be attempted and writes authError
    // when a refresh fails, so the mock must expose both, as the real AuthStore does.
    authStore = Object.assign(
      jasmine.createSpyObj<Pick<AuthStore, 'clearSession' | 'refreshAccessToken'>>('AuthStore', ['clearSession', 'refreshAccessToken']),
      { token: signal<string | null>('current-access-token'), authError: signal<unknown>(null) }
    );

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthStore, useValue: authStore },
        {
          provide: AccountStore,
          useValue: {
            clear: jasmine.createSpy('clear')
          }
        },
        {
          provide: GlobalErrorStore,
          useValue: {
            set: jasmine.createSpy('set')
          }
        }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const unauthorizedBody = (code: string, path: string) => ({
    timestamp: '2026-05-12T17:00:00Z',
    status: 401,
    error: 'Unauthorized',
    code,
    message: 'Unauthorized.',
    path,
    correlationId: null,
    details: []
  });

  it('clears the session on a 401 from a non-refreshable endpoint without trying to refresh', () => {
    http.post('/api/v1/auth/login', {}).subscribe({ error: () => undefined });

    httpTesting.expectOne('/api/v1/auth/login').flush(unauthorizedBody('INVALID_CREDENTIALS', '/api/v1/auth/login'), { status: 401, statusText: 'Unauthorized' });

    expect(authStore.clearSession).toHaveBeenCalled();
    expect(authStore.refreshAccessToken).not.toHaveBeenCalled();
  });

  it('tries to refresh on any 401 while a session token exists (since 27fbde8) and clears the session if refresh fails', () => {
    authStore.refreshAccessToken.and.returnValue(throwError(() => new Error('refresh failed')));

    http.get('/api/v1/accounts').subscribe({ error: () => undefined });
    httpTesting.expectOne('/api/v1/accounts').flush(unauthorizedBody('INVALID_TOKEN', '/api/v1/accounts'), { status: 401, statusText: 'Unauthorized' });

    expect(authStore.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(authStore.clearSession).toHaveBeenCalled();
  });

  it('does not attempt a refresh when there is no session token', () => {
    authStore.token.set(null);

    http.get('/api/v1/accounts').subscribe({ error: () => undefined });
    httpTesting.expectOne('/api/v1/accounts').flush(
      { timestamp: '2026-05-12T17:00:00Z', status: 401, error: 'Unauthorized', code: 'TOKEN_EXPIRED', message: 'Token has expired.', path: '/api/v1/accounts', correlationId: null, details: [] },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(authStore.refreshAccessToken).not.toHaveBeenCalled();
    expect(authStore.clearSession).toHaveBeenCalled();
  });

  it('refreshes the access token and retries the original request on TOKEN_EXPIRED', (done) => {
    authStore.refreshAccessToken.and.returnValue(
      of({
        accessToken: 'new-access-token',
        tokenType: 'Bearer' as const,
        expiresIn: 3600,
        user: { userId: 1, participantId: 2, email: 'demo@example.com', fullName: 'Demo User', globalRoles: ['USER' as const] }
      })
    );

    http.get('/api/v1/accounts').subscribe({
      next: (response) => {
        expect(response).toEqual({ ok: true });
        expect(authStore.clearSession).not.toHaveBeenCalled();
        done();
      },
      error: () => done.fail('expected the retried request to succeed')
    });

    const firstRequest = httpTesting.expectOne('/api/v1/accounts');
    firstRequest.flush(
      {
        timestamp: '2026-05-12T17:00:00Z',
        status: 401,
        error: 'Unauthorized',
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired.',
        path: '/api/v1/accounts',
        correlationId: null,
        details: []
      },
      { status: 401, statusText: 'Unauthorized' }
    );

    const retriedRequest = httpTesting.expectOne('/api/v1/accounts');
    expect(retriedRequest.request.headers.get('Authorization')).toBe('Bearer new-access-token');
    retriedRequest.flush({ ok: true });
  });

  it('clears the session and does not retry when the refresh call itself fails', (done) => {
    authStore.refreshAccessToken.and.returnValue(throwError(() => new Error('refresh failed')));

    http.get('/api/v1/accounts').subscribe({
      error: () => {
        expect(authStore.clearSession).toHaveBeenCalled();
        expect(authStore.authError()).toEqual(jasmine.objectContaining({ code: 'TOKEN_EXPIRED' }));
        done();
      }
    });

    const firstRequest = httpTesting.expectOne('/api/v1/accounts');
    firstRequest.flush(
      {
        timestamp: '2026-05-12T17:00:00Z',
        status: 401,
        error: 'Unauthorized',
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired.',
        path: '/api/v1/accounts',
        correlationId: null,
        details: []
      },
      { status: 401, statusText: 'Unauthorized' }
    );
  });
});
