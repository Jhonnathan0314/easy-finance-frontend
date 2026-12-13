import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AssetFormComponent } from './asset-form.component';
import { asset, assetsProviders, httpError } from './assets.fixtures';
import { AssetView } from '../../shared/models';

describe('AssetFormComponent (EF-12)', () => {
  let fixture: ComponentFixture<AssetFormComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(existing: AssetView | null = null, options: Parameters<typeof assetsProviders>[0] = {}) {
    const ctx = assetsProviders(options);
    TestBed.configureTestingModule({ imports: [AssetFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(AssetFormComponent);
    if (existing) {
      fixture.componentRef.setInput('asset', existing);
    }
    fixture.detectChanges();
    return ctx;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('validates required name, percentage range and owner before calling the API', () => {
    const { api } = setup();
    fixture.componentInstance.form.patchValue({ scope: 'INDIVIDUAL' });
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('nombre');
    fixture.componentInstance.form.patchValue({ name: 'Carro' });
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('titular');
    fixture.componentInstance.form.patchValue({ scope: 'FAMILY', percent: 150 });
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('100');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('creates a family asset with percent, effective date and an idempotency key', () => {
    const { api } = setup();
    api.create.and.returnValue(of({ asset: asset({ id: 5 }), replayed: false }));
    let saved: AssetView | null = null;
    fixture.componentInstance.saved.subscribe((a) => (saved = a));
    fixture.componentInstance.form.patchValue({ name: ' Apto ', kind: 'REAL_ESTATE', scope: 'FAMILY', percent: 50, cost: 300_000_000 });
    const key = fixture.componentInstance.idempotencyKey;
    fixture.componentInstance.submit();
    const body = api.create.calls.mostRecent().args[1];
    expect(body.name).toBe('Apto');
    expect(body.ownershipPercent).toBe(50);
    expect(body.declaredAcquisitionCost).toBe(300_000_000);
    expect(body.ownerParticipantId).toBeNull();
    expect(body.idempotencyKey).toBe(key);
    expect((saved as AssetView | null)?.id).toBe(5);
  });

  it('MEMBER can only create INDIVIDUAL assets owned by itself', () => {
    const { api } = setup(null, { role: 'ACCOUNT_MEMBER' });
    expect(q('asset-scope')?.textContent).not.toContain('Familiar');
    api.create.and.returnValue(of({ asset: asset({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }) }));
    fixture.componentInstance.form.patchValue({ name: 'Moto', kind: 'VEHICLE' });
    fixture.componentInstance.submit();
    const body = api.create.calls.mostRecent().args[1];
    expect(body.scope).toBe('INDIVIDUAL');
    expect(body.ownerParticipantId).toBe(9);
  });

  it('reuses the key on a failed retry and renews it when the data changes; maps the kind guard error', () => {
    const { api } = setup();
    api.create.and.returnValue(throwError(() => httpError(422, 'ASSET_KIND_NOT_ALLOWED')));
    fixture.componentInstance.form.patchValue({ name: 'X', scope: 'FAMILY' });
    const first = fixture.componentInstance.idempotencyKey;
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('no está permitido');
    fixture.componentInstance.submit();
    expect(api.create.calls.argsFor(1)[1].idempotencyKey).toBe(first);
    fixture.componentInstance.form.patchValue({ name: 'Y' });
    expect(fixture.componentInstance.idempotencyKey).not.toBe(first);
  });

  it('edits with the current version and reports a version conflict', () => {
    const { api } = setup(asset({ version: 4 }));
    api.update.and.returnValue(throwError(() => httpError(409, 'ASSET_VERSION_CONFLICT')));
    let conflicts = 0;
    fixture.componentInstance.conflict.subscribe(() => conflicts++);
    fixture.componentInstance.form.patchValue({ name: 'Nuevo nombre' });
    fixture.componentInstance.submit();
    expect(api.update.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ name: 'Nuevo nombre', version: 4 }));
    expect(conflicts).toBe(1);
    expect(fixture.componentInstance.error()).toContain('Otra persona modificó');
  });
});
