import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { RolesApi } from './cu2.api';
import { Cu2Page } from './cu2.page';
import { RoleDetail, RolePermission } from './cu2.models';

const permission: RolePermission = {
  code: 'view_announcements', name: 'Ver comunicados', description: '', module: 'comunidad', is_active: true,
};
const role: RoleDetail = {
  slug: 'residente', name: 'Residente', description: 'Plantilla', is_active: true, permissions: [permission],
};

function render(isSuperuser: boolean) {
  const updateRolePermissions = vi.fn().mockReturnValue(of(role));
  TestBed.configureTestingModule({
    imports: [Cu2Page],
    providers: [
      { provide: AuthService, useValue: { user: signal({ is_superuser: isSuperuser }) } },
      {
        provide: RolesApi,
        useValue: {
          listRoles: () => of([role]),
          listPermissions: () => of([permission]),
          getRolePermissions: () => of(role),
          listPendingResidents: () => of([]),
          updateRolePermissions,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Cu2Page);
  fixture.detectChanges();
  fixture.componentInstance.selectRole(role);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, updateRolePermissions };
}

describe('CU02: permisos efectivos en la gestión de roles', () => {
  it('un administrador de condominio ve las plantillas en solo lectura', () => {
    const { fixture, component, updateRolePermissions } = render(false);
    const element = fixture.nativeElement as HTMLElement;

    expect(component.canEditTemplates()).toBe(false);
    expect(element.querySelector('[data-testid="roles-read-only"]')).not.toBeNull();
    expect(element.textContent).not.toContain('Guardar cambios');
    const checkbox = element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox?.disabled).toBe(true);

    // Aun forzando la acción desde código, no se envía ninguna modificación.
    component.togglePermission('view_announcements', { target: { checked: false } } as unknown as Event);
    component.saveChanges();
    expect(updateRolePermissions).not.toHaveBeenCalled();
  });

  it('el administrador de la plataforma puede editar y guardar', () => {
    const { fixture, component, updateRolePermissions } = render(true);
    const element = fixture.nativeElement as HTMLElement;

    expect(component.canEditTemplates()).toBe(true);
    expect(element.querySelector('[data-testid="roles-read-only"]')).toBeNull();
    expect(element.textContent).toContain('Guardar cambios');

    component.togglePermission('view_announcements', { target: { checked: false } } as unknown as Event);
    component.saveChanges();
    expect(updateRolePermissions).toHaveBeenCalledWith('residente', { permissions: [] });
  });
});
