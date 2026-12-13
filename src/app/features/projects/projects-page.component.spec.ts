import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AccountStore } from '../../core/state/account.store';
import { ProjectsStore } from '../../core/projects/projects.store';
import { ProjectsPageComponent } from './projects-page.component';

describe('ProjectsPageComponent loading errors', () => {
  let fixture: ComponentFixture<ProjectsPageComponent>;

  function configure(store: Partial<ProjectsStore>): void {
    TestBed.configureTestingModule({
      imports: [ProjectsPageComponent],
      providers: [
        provideRouter([]),
        { provide: AccountStore, useValue: { selectedAccountId: signal(1) } },
        { provide: ProjectsStore, useValue: store }
      ]
    });
  }

  it('does not show the empty state when loading the list fails', async () => {
    const store = {
      projects: signal([]), loading: signal(false), error: signal({ status: 500 }),
      load: jasmine.createSpy('load').and.returnValue(of([]))
    } as unknown as ProjectsStore;
    configure(store);
    await TestBed.compileComponents();
    fixture = TestBed.createComponent(ProjectsPageComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar los proyectos');
    expect(fixture.nativeElement.textContent).not.toContain('Aún no hay proyectos');
  });
});
