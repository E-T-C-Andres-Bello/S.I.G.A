import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_ADMIN_ROLES,
  ANALYTIC_ROLES,
  assertAuthorizedRole,
  canRoleAccessDashboardPath,
  canWritePasantias,
  canWritePestCoordination,
  getControlEstudiosPermissions,
  PASANTIAS_READ_ROLES,
  PEDAGOGICAL_SUPERVISION_ROLES,
  PEST_COORD_READ_ROLES,
} from "../rbac";
import {
  INSTITUTIONAL_ROLE_CODES,
  resolveEffectiveActiveRole,
  ROLE_HOME_ROUTES,
  type ActiveRoleAssignment,
} from "../roles-catalog";

test("all 12 institutional roles have home routes and consistent hierarchy groups", () => {
  assert.equal(INSTITUTIONAL_ROLE_CODES.length, 12);
  assert.equal(ALL_ADMIN_ROLES.length, 10);
  assert.equal(ROLE_HOME_ROUTES.coordinador_mencion, "/analitica/mencion");
  assert.equal(ROLE_HOME_ROUTES.coordinador_cultura, "/cartelera/gestion");
  assert.equal(
    ROLE_HOME_ROUTES.orientacion,
    "/control-estudios/orientacion"
  );

  for (const role of INSTITUTIONAL_ROLE_CODES) {
    assert.ok(ROLE_HOME_ROUTES[role]?.startsWith("/"));
  }
});

test("RBAC enforces strict confidential isolation for Orientación K12", () => {
  assert.equal(
    canRoleAccessDashboardPath("orientacion", "/control-estudios/orientacion"),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath("direccion", "/control-estudios/orientacion"),
    true
  );

  const blockedRoles = INSTITUTIONAL_ROLE_CODES.filter(
    (r) => r !== "orientacion" && r !== "direccion"
  );
  for (const role of blockedRoles) {
    assert.equal(
      canRoleAccessDashboardPath(role, "/control-estudios/orientacion"),
      false,
      `${role} must not access /control-estudios/orientacion`
    );
  }
});

test("coordinador_cultura is strictly scoped to editorial, feria PEST reading, and notifications", () => {
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/cartelera/gestion"),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/estudiante/cartelera"),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath(
      "coordinador_cultura",
      "/proyectos/coordinacion"
    ),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/notificaciones"),
    true
  );

  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/analitica"),
    false
  );
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/analitica/roles"),
    false
  );
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/control-estudios"),
    false
  );
  assert.equal(
    canRoleAccessDashboardPath("coordinador_cultura", "/pasantias"),
    false
  );
  assert.equal(canWritePestCoordination("coordinador_cultura"), false);
});

test("Control de Estudios permissions isolate write operations vs component/supervision read-only views", () => {
  const dirPerms = getControlEstudiosPermissions("direccion");
  assert.equal(dirPerms.canEditStructure, true);
  assert.equal(dirPerms.canEditGrades, true);
  assert.equal(dirPerms.canManageTramites, true);
  assert.equal(dirPerms.componentScope, null);

  const subAcad = getControlEstudiosPermissions("subdirector_academico");
  assert.equal(subAcad.canViewOverview, true);
  assert.equal(subAcad.canEditStructure, false);
  assert.equal(subAcad.canEditEnrollments, false);
  assert.equal(subAcad.canEditGrades, true);
  assert.equal(subAcad.canReopenMomento, true);
  assert.equal(subAcad.canEditSchedules, false);
  assert.equal(subAcad.canManageTramites, false);

  const subTec = getControlEstudiosPermissions("subdirector_tecnico");
  assert.equal(subTec.canViewOverview, false);
  assert.equal(subTec.canEditGrades, false);
  assert.equal(subTec.canEditSchedules, false);

  const coordCient = getControlEstudiosPermissions(
    "coordinador_formacion_cientifica"
  );
  assert.equal(coordCient.componentScope, "formacion_cientifica_tecnologica");
  assert.equal(coordCient.canEditGrades, false);

  const coordGen = getControlEstudiosPermissions(
    "coordinador_formacion_general"
  );
  assert.equal(coordGen.componentScope, "formacion_general");
  assert.equal(coordGen.canEditSchedules, false);

  assert.equal(
    canRoleAccessDashboardPath(
      "coordinador_formacion_cientifica",
      "/control-estudios/gestion"
    ),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath(
      "coordinador_formacion_general",
      "/control-estudios/horarios"
    ),
    true
  );
  assert.equal(
    canRoleAccessDashboardPath(
      "coordinador_formacion_general",
      "/control-estudios/tramites"
    ),
    false
  );
});

test("Analytical, pedagogical supervision, pasantías, and PEST access matrices match official rules", () => {
  for (const role of ANALYTIC_ROLES) {
    assert.equal(canRoleAccessDashboardPath(role, "/analitica"), true);
  }
  for (const role of PEDAGOGICAL_SUPERVISION_ROLES) {
    assert.equal(
      canRoleAccessDashboardPath(role, "/analitica/mencion"),
      true
    );
  }
  for (const role of PASANTIAS_READ_ROLES) {
    assert.equal(canRoleAccessDashboardPath(role, "/pasantias"), true);
  }
  for (const role of PEST_COORD_READ_ROLES) {
    assert.equal(
      canRoleAccessDashboardPath(role, "/proyectos/coordinacion"),
      true
    );
  }

  assert.equal(canWritePasantias("coordinador_pasantias"), true);
  assert.equal(canWritePasantias("subdirector_tecnico"), true);
  assert.equal(canWritePasantias("direccion"), true);
  assert.equal(canWritePasantias("control_estudios"), false);
  assert.equal(canWritePasantias("subdirector_academico"), false);

  assert.equal(canWritePestCoordination("coordinador_mencion"), true);
  assert.equal(
    canWritePestCoordination("coordinador_formacion_cientifica"),
    true
  );
  assert.equal(canWritePestCoordination("coordinador_pasantias"), false);
});

test("assertAuthorizedRole and resolveEffectiveActiveRole fail closed on invalid roles or unverified workspaces", () => {
  assert.equal(
    assertAuthorizedRole(
      { primaryRole: "docente", accessTier: "suspended" },
      ["docente"]
    ).ok,
    false
  );
  assert.equal(
    assertAuthorizedRole(
      { primaryRole: "control_estudios", accessTier: "provisional_cedula" },
      ["control_estudios"],
      { requireVerifiedWorkspace: true }
    ).ok,
    false
  );

  const roles: ActiveRoleAssignment[] = [
    {
      code: "coordinador_formacion_cientifica",
      name: "Coordinador de Formación Científica y Tecnológica",
      hierarchyLevel: 48,
      mencionId: null,
      mencionName: null,
    },
    {
      code: "docente",
      name: "Docente",
      hierarchyLevel: 20,
      mencionId: null,
      mencionName: null,
    },
  ];

  // Cookie válida cambia la vista activa
  const switched = resolveEffectiveActiveRole(
    roles,
    "coordinador_formacion_cientifica",
    "docente"
  );
  assert.equal(switched.effectiveRole, "docente");

  // Cookie forjada con rol no asignado revierte de forma fail-closed
  const forged = resolveEffectiveActiveRole(
    roles,
    "coordinador_formacion_cientifica",
    "direccion"
  );
  assert.equal(forged.effectiveRole, "coordinador_formacion_cientifica");
});
