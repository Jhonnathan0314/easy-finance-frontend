import { DialogService } from '../../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';

import { AccountsApiService } from '../../../core/accounts/accounts-api.service';
import { PeriodsApiService } from '../../../core/periods/periods-api.service';
import { AccountStore } from '../../../core/state/account.store';
import { AccountMemberResponseDto, AccountResponseDto } from '../../../shared/models';
import { AccountMembersPageComponent } from './account-members-page.component';

describe('AccountMembersPageComponent', () => {
  const account: AccountResponseDto = {
    id: 1,
    name: 'Casa',
    description: null,
    status: 'ACTIVE',
    currentUserRole: 'ACCOUNT_ADMIN',
    createdAt: '',
    updatedAt: ''
  };

  const member: AccountMemberResponseDto = {
    participantId: 10,
    email: 'member@example.com',
    displayName: 'Member User',
    role: 'ACCOUNT_MEMBER',
    status: 'ACTIVE',
    joinedAt: '2026-01-01T00:00:00Z'
  };

  function configure(options: {
    role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
    archived?: boolean;
    members?: AccountMemberResponseDto[];
    changeRoleFails?: boolean;
  } = {}): {
    fixture: ComponentFixture<AccountMembersPageComponent>;
    api: jasmine.SpyObj<AccountsApiService>;
    accountStore: { selectAccount: jasmine.Spy; updateAccount: jasmine.Spy };
    router: Router;
  } {
    const selectedAccount = {
      ...account,
      currentUserRole: options.role ?? 'ACCOUNT_ADMIN',
      status: options.archived ? 'ARCHIVED' : 'ACTIVE'
    } as AccountResponseDto;
    const api = jasmine.createSpyObj<AccountsApiService>('AccountsApiService', [
      'listMembers',
      'addMember',
      'changeMemberRole',
      'removeMember'
    ]);

    api.listMembers.and.returnValue(of(options.members ?? [member]));
    api.addMember.and.returnValue(of(member));
    api.changeMemberRole.and.returnValue(
      options.changeRoleFails
        ? throwError(() => ({ error: { code: 'ACCOUNT_LAST_ADMIN_REQUIRED' } }))
        : of({ ...member, role: 'ACCOUNT_ADMIN' })
    );
    api.removeMember.and.returnValue(of(undefined));
    const accountStore = {
      selectedAccountId: signal(1),
      selectedAccount: signal(selectedAccount),
      selectedAccountArchived: signal(Boolean(options.archived)),
      selectAccount: jasmine.createSpy('selectAccount'),
      updateAccount: jasmine.createSpy('updateAccount').and.callFake((_accountId: number, request: { name: string; description?: string | null }) =>
        of({
          ...selectedAccount,
          name: request.name,
          description: request.description ?? null
        })
      )
    };

    TestBed.configureTestingModule({
      imports: [AccountMembersPageComponent],
      providers: [
        provideRouter([]),
        { provide: PeriodsApiService, useValue: { getPeriodConfig: () => of({ accountId: 1, configs: [] }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'accountId' ? '1' : null)
              }
            }
          }
        },
        {
          provide: AccountStore,
          useValue: accountStore
        },
        { provide: AccountsApiService, useValue: api }
      ]
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(AccountMembersPageComponent);
    fixture.detectChanges();
    return { fixture, api, accountStore, router };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('lists members on load', () => {
    const { fixture, api } = configure();

    expect(api.listMembers).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.textContent).toContain('member@example.com');
    expect(fixture.nativeElement.textContent).toContain('Miembro');
  });

  it('shows the financial cycle section to admins (editable) and members (read-only) (EF-07)', () => {
    const admin = configure({ role: 'ACCOUNT_ADMIN' }).fixture;
    expect(admin.nativeElement.textContent).toContain('Ciclo financiero');
    expect(admin.nativeElement.querySelector('form.pc-form')).not.toBeNull();

    TestBed.resetTestingModule();
    const memberView = configure({ role: 'ACCOUNT_MEMBER' }).fixture;
    expect(memberView.nativeElement.textContent).toContain('Ciclo financiero');
    expect(memberView.nativeElement.querySelector('form.pc-form')).toBeNull();
  });

  it('shows clear navigation actions in account detail', () => {
    const { fixture } = configure();
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Volver a cuentas');
    expect(text).toContain('Ir al resumen general');
  });

  it('shows edit account action for admins', () => {
    const { fixture } = configure({ role: 'ACCOUNT_ADMIN' });
    expect(fixture.nativeElement.textContent).toContain('Editar cuenta');
  });

  it('hides edit account action for non-admin members', () => {
    const { fixture } = configure({ role: 'ACCOUNT_MEMBER' });
    expect(fixture.nativeElement.textContent).not.toContain('Editar cuenta');
  });

  it('opens account edit form when clicking edit account', () => {
    const { fixture } = configure();
    fixture.componentInstance.startEditAccount();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Guardar');
    expect(fixture.nativeElement.textContent).toContain('Cancelar');
  });

  it('validates required account name and max length 120', () => {
    const { fixture } = configure();
    fixture.componentInstance.startEditAccount();
    const form = fixture.componentInstance.editAccountForm;

    form.controls.name.setValue('');
    expect(form.controls.name.hasError('required')).toBeTrue();

    form.controls.name.setValue('a'.repeat(121));
    expect(form.controls.name.hasError('maxlength')).toBeTrue();
  });

  it('disables account save when there are no changes', () => {
    const { fixture } = configure();
    fixture.componentInstance.startEditAccount();
    fixture.detectChanges();

    expect(fixture.componentInstance.canSaveAccountChanges()).toBeFalse();
  });

  it('updates account through store and shows success message', () => {
    const { fixture, accountStore } = configure();
    fixture.componentInstance.startEditAccount();
    fixture.componentInstance.editAccountForm.patchValue({ name: 'Casa editada', description: 'Nueva desc' });

    fixture.componentInstance.saveAccountChanges();

    expect(accountStore.updateAccount).toHaveBeenCalledWith(1, { name: 'Casa editada', description: 'Nueva desc' });
    expect(fixture.componentInstance.successMessage()).toBe('Cuenta actualizada correctamente.');
  });

  it('cancels account edit and discards local changes', () => {
    const { fixture } = configure();
    fixture.componentInstance.startEditAccount();
    fixture.componentInstance.editAccountForm.patchValue({ name: 'Temporal' });

    fixture.componentInstance.cancelEditAccount();

    expect(fixture.componentInstance.isEditingAccount()).toBeFalse();
    expect(fixture.componentInstance.editAccountForm.value.name).toBe('');
  });

  it('selects the account before navigating to dashboard from detail', () => {
    const { fixture, accountStore, router } = configure();

    fixture.componentInstance.goToDashboard();

    expect(accountStore.selectAccount).toHaveBeenCalledWith(jasmine.objectContaining({ id: 1 }));
    expect(router.navigate).toHaveBeenCalledWith(['/app/accounts', 1, 'dashboard']);
  });

  it('validates required and valid email before adding a member', () => {
    const { fixture } = configure();
    const component = fixture.componentInstance;

    component.addMemberForm.patchValue({ email: '' });
    expect(component.addMemberForm.controls.email.hasError('required')).toBeTrue();

    component.addMemberForm.patchValue({ email: 'invalid-email' });
    expect(component.addMemberForm.controls.email.hasError('email')).toBeTrue();
  });

  it('adds a member and refreshes the list', () => {
    const { fixture, api } = configure();
    const component = fixture.componentInstance;

    component.addMemberForm.setValue({ email: 'new@example.com', role: 'ACCOUNT_MEMBER' });
    component.addMember();

    expect(api.addMember).toHaveBeenCalledWith(1, { email: 'new@example.com', role: 'ACCOUNT_MEMBER' });
    expect(api.listMembers).toHaveBeenCalledTimes(2);
  });

  it('hides write actions for account members', () => {
    const { fixture } = configure({ role: 'ACCOUNT_MEMBER' });
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Solo lectura');
    expect(text).not.toContain('Agregar miembro');
    expect(text).not.toContain('Remover');
  });

  it('blocks write actions when account is archived', () => {
    const { fixture } = configure({ archived: true });
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('La cuenta está archivada');
    expect(text).not.toContain('Agregar miembro');
    expect(text).not.toContain('Remover');
  });

  it('changes an active member role', () => {
    const { fixture, api } = configure();
    const select = { value: 'ACCOUNT_ADMIN' } as HTMLSelectElement;

    fixture.componentInstance.stageRoleChange(member, { target: select } as unknown as Event);
    fixture.componentInstance.saveRoleChange(member);

    expect(api.changeMemberRole).toHaveBeenCalledWith(1, 10, { role: 'ACCOUNT_ADMIN' });
  });

  it('shows the real current admin role in the member select', () => {
    const admin = { ...member, role: 'ACCOUNT_ADMIN' as const };
    const { fixture } = configure({ members: [admin] });
    const selects = fixture.nativeElement.querySelectorAll('select') as NodeListOf<HTMLSelectElement>;
    const memberRoleSelect = selects[1];

    expect(memberRoleSelect.value).toBe('ACCOUNT_ADMIN');
  });

  it('shows the real current member role in the member select', () => {
    const { fixture } = configure();
    const selects = fixture.nativeElement.querySelectorAll('select') as NodeListOf<HTMLSelectElement>;
    const memberRoleSelect = selects[1];

    expect(memberRoleSelect.value).toBe('ACCOUNT_MEMBER');
  });

  it('stages role changes without calling the backend immediately', () => {
    const { fixture, api } = configure();
    const select = { value: 'ACCOUNT_ADMIN' } as HTMLSelectElement;

    fixture.componentInstance.stageRoleChange(member, { target: select } as unknown as Event);

    expect(fixture.componentInstance.hasPendingRoleChange(member)).toBeTrue();
    expect(api.changeMemberRole).not.toHaveBeenCalled();
  });

  it('shows the save action only when a role change is pending', () => {
    const { fixture } = configure();

    const membersText = () => fixture.nativeElement.querySelector('.members-list').textContent;
    expect(membersText()).not.toContain('Guardar');

    fixture.componentInstance.stageRoleChange(member, { target: { value: 'ACCOUNT_ADMIN' } } as unknown as Event);
    fixture.detectChanges();

    expect(membersText()).toContain('Guardar');
  });

  it('removes the pending role change when returning to the original role', () => {
    const { fixture } = configure();

    fixture.componentInstance.stageRoleChange(member, { target: { value: 'ACCOUNT_ADMIN' } } as unknown as Event);
    expect(fixture.componentInstance.hasPendingRoleChange(member)).toBeTrue();

    fixture.componentInstance.stageRoleChange(member, { target: { value: 'ACCOUNT_MEMBER' } } as unknown as Event);

    expect(fixture.componentInstance.hasPendingRoleChange(member)).toBeFalse();
  });

  it('clears pending role changes after saving', () => {
    const { fixture } = configure();

    fixture.componentInstance.stageRoleChange(member, { target: { value: 'ACCOUNT_ADMIN' } } as unknown as Event);
    fixture.componentInstance.saveRoleChange(member);

    expect(fixture.componentInstance.hasPendingRoleChange(member)).toBeFalse();
  });

  it('removes an active member after confirmation', async () => {
    const { fixture, api } = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

    fixture.componentInstance.removeMember(member);

    await new Promise((resolve) => setTimeout(resolve));
    expect(api.removeMember).toHaveBeenCalledWith(1, 10);
    expect(api.listMembers).toHaveBeenCalledTimes(2);
  });

  it('does not remove the member when the confirmation is dismissed', async () => {
    const { fixture, api } = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);

    fixture.componentInstance.removeMember(member);

    await new Promise((resolve) => setTimeout(resolve));
    expect(api.removeMember).not.toHaveBeenCalled();
  });

  it('asks a destructive confirmation naming the member and sends a single request while it is in flight', async () => {
    const { fixture, api } = configure();
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    api.removeMember.and.returnValue(new Subject<void>());

    fixture.componentInstance.removeMember(member);
    fixture.componentInstance.removeMember(member);

    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm.calls.first().args[0].destructive).toBeTrue();
    expect(confirm.calls.first().args[0].message).toContain(member.displayName || member.email);
    expect(api.removeMember).toHaveBeenCalledTimes(1);
  });

  it('does not demote an administrator when the confirmation is dismissed and demotes after accepting', async () => {
    const admin = { ...member, role: 'ACCOUNT_ADMIN' as const };
    const { fixture, api } = configure({ members: [admin] });
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    const select = { value: 'ACCOUNT_MEMBER' } as HTMLSelectElement;
    fixture.componentInstance.stageRoleChange(admin, { target: select } as unknown as Event);

    fixture.componentInstance.saveRoleChange(admin);
    await new Promise((resolve) => setTimeout(resolve));
    expect(api.changeMemberRole).not.toHaveBeenCalled();

    confirm.and.resolveTo(true);
    fixture.componentInstance.saveRoleChange(admin);
    await new Promise((resolve) => setTimeout(resolve));
    expect(api.changeMemberRole).toHaveBeenCalledTimes(1);
  });

  it('shows a clear last-admin error', async () => {
    const admin = { ...member, role: 'ACCOUNT_ADMIN' as const };
    const { fixture } = configure({ members: [admin], changeRoleFails: true });
    const select = { value: 'ACCOUNT_MEMBER' } as HTMLSelectElement;
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

    fixture.componentInstance.stageRoleChange(admin, { target: select } as unknown as Event);
    fixture.componentInstance.saveRoleChange(admin);

    await new Promise((resolve) => setTimeout(resolve));
    expect(fixture.componentInstance.errorMessage()).toBe('La cuenta debe conservar al menos un administrador activo.');
  });

  it('opens one demotion dialog and one request when the save is triggered twice', async () => {
    const admin = { ...member, role: 'ACCOUNT_ADMIN' as const };
    const { fixture, api } = configure({ members: [admin] });
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    fixture.componentInstance.stageRoleChange(admin, { target: { value: 'ACCOUNT_MEMBER' } } as unknown as Event);

    fixture.componentInstance.saveRoleChange(admin);
    fixture.componentInstance.saveRoleChange(admin);

    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api.changeMemberRole).toHaveBeenCalledTimes(1);
  });

  it('aborts the demotion when the staged change is discarded while the dialog is open', async () => {
    const admin = { ...member, role: 'ACCOUNT_ADMIN' as const };
    const { fixture, api } = configure({ members: [admin] });
    let accept!: (value: boolean) => void;
    spyOn(TestBed.inject(DialogService), 'confirm').and.returnValue(new Promise<boolean>((resolve) => (accept = resolve)));
    fixture.componentInstance.stageRoleChange(admin, { target: { value: 'ACCOUNT_MEMBER' } } as unknown as Event);

    fixture.componentInstance.saveRoleChange(admin);
    fixture.componentInstance.stageRoleChange(admin, { target: { value: 'ACCOUNT_ADMIN' } } as unknown as Event);
    accept(true);

    await new Promise((resolve) => setTimeout(resolve));
    expect(api.changeMemberRole).not.toHaveBeenCalled();
  });

  it('does not send a second removal request while the first dialog is still open', async () => {
    const { fixture, api } = configure();
    let accept!: (value: boolean) => void;
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.returnValue(new Promise<boolean>((resolve) => (accept = resolve)));

    fixture.componentInstance.removeMember(member);
    fixture.componentInstance.removeMember(member);
    accept(true);

    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api.removeMember).toHaveBeenCalledTimes(1);
  });
});
