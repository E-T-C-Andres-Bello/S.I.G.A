"use server";

import { revalidatePath } from "next/cache";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { callNeonRpcScalar, querySingleRow, withUserDb } from "@/lib/db/neon";
import { devWarn } from "@/lib/dev-logger";
import { evaluateStudentPortfolio } from "@/features/portafolio/cv-scoring";
import {
  studentPortfolioDraftSchema,
  type StudentPortfolioDraft,
} from "@/lib/validators/portfolio";

export interface SavePortfolioActionResult {
  ok: boolean;
  message: string;
  verificationCode?: string;
  publicSlug?: string | null;
  isPublic?: boolean;
  completenessScore?: number;
  updatedAt?: string;
}

export async function saveStudentPortfolioAction(
  rawInput: StudentPortfolioDraft,
  _contextMeta?: {
    mencionCode?: string | null;
    mencionName?: string | null;
    gradeYear?: number | null;
  }
): Promise<SavePortfolioActionResult> {
  void _contextMeta;
  const ctx = await resolveDashboardUserContextOrNull();
  if (!ctx.ok) {
    return {
      ok: false,
      message: "Tu sesión institucional expiró. Inicia sesión nuevamente.",
    };
  }
  const { profile } = ctx;

  const auth = assertAuthorizedRole(
    profile,
    ["estudiante", "control_estudios", "direccion"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  const parsed = studentPortfolioDraftSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Revisa los campos de tu portafolio antes de guardar.",
    };
  }

  const draft = parsed.data;

  try {
    const txResult = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        // Obtener contexto académico real y slug anterior desde BD (no confiar en parámetros del cliente)
        const serverCtx = await querySingleRow<{
          mencion_code: string | null;
          mencion_name: string | null;
          grade_year: number | null;
          old_public_slug: string | null;
        }>(
          client,
          `SELECT
             (
               SELECT m.code
                 FROM public.enrollments e
                 JOIN public.school_years sy ON sy.id = e.school_year_id
                 LEFT JOIN public.menciones m ON m.id = e.mencion_id
                WHERE e.student_user_id = $1::uuid AND e.deleted_at IS NULL
                ORDER BY sy.is_current DESC, sy.start_date DESC
                LIMIT 1
             ) AS mencion_code,
             (
               SELECT m.name
                 FROM public.enrollments e
                 JOIN public.school_years sy ON sy.id = e.school_year_id
                 LEFT JOIN public.menciones m ON m.id = e.mencion_id
                WHERE e.student_user_id = $1::uuid AND e.deleted_at IS NULL
                ORDER BY sy.is_current DESC, sy.start_date DESC
                LIMIT 1
             ) AS mencion_name,
             (
               SELECT e.grade_year
                 FROM public.enrollments e
                 JOIN public.school_years sy ON sy.id = e.school_year_id
                WHERE e.student_user_id = $1::uuid AND e.deleted_at IS NULL
                ORDER BY sy.is_current DESC, sy.start_date DESC
                LIMIT 1
             ) AS grade_year,
             (
               SELECT sp.public_slug
                 FROM public.student_portfolios sp
                WHERE sp.student_user_id = $1::uuid
                LIMIT 1
             ) AS old_public_slug`,
          [profile.internalUserId]
        );

        const evaluation = evaluateStudentPortfolio(draft, {
          mencionCode: serverCtx?.mencion_code ?? null,
          mencionName: serverCtx?.mencion_name ?? null,
          gradeYear: serverCtx?.grade_year ?? null,
        });

        const rpcResult = await callNeonRpcScalar<{
          ok?: boolean;
          verification_code?: string;
          public_slug?: string | null;
          is_public?: boolean;
          completeness_score?: number;
          updated_at?: string;
        }>(client, "siga_guardar_portafolio_estudiante", {
          p_template_id: draft.templateId,
          p_design_config: JSON.stringify(draft.designConfig),
          p_headline: draft.headline,
          p_about_summary: draft.aboutSummary,
          p_contact_meta: JSON.stringify(draft.contactMeta),
          p_skills: JSON.stringify(draft.skills),
          p_languages: JSON.stringify(draft.languages),
          p_projects: JSON.stringify(draft.projects),
          p_experience: JSON.stringify(draft.experience),
          p_certifications: JSON.stringify(draft.certifications),
          p_custom_sections: JSON.stringify(draft.customSections),
          p_completeness_score: evaluation.totalScore,
          p_is_public: draft.isPublic,
          p_public_slug: draft.publicSlug || null,
          p_privacy_settings: JSON.stringify(draft.privacySettings),
        });

        return {
          rpcResult,
          oldPublicSlug: serverCtx?.old_public_slug ?? null,
          totalScore: evaluation.totalScore,
        };
      }
    );

    const { rpcResult, oldPublicSlug, totalScore } = txResult;

    if (!rpcResult || !rpcResult.ok) {
      return {
        ok: false,
        message: "No se pudo guardar tu portafolio en este momento.",
      };
    }

    revalidatePath("/estudiante/portafolio");
    if (oldPublicSlug && oldPublicSlug !== rpcResult.public_slug) {
      revalidatePath(`/portafolio/${oldPublicSlug}`);
    }
    if (rpcResult.public_slug) {
      revalidatePath(`/portafolio/${rpcResult.public_slug}`);
    }

    return {
      ok: true,
      message: "Portafolio técnico guardado y actualizado.",
      verificationCode: rpcResult.verification_code,
      publicSlug: rpcResult.public_slug ?? null,
      isPublic: Boolean(rpcResult.is_public),
      completenessScore: rpcResult.completeness_score ?? totalScore,
      updatedAt: rpcResult.updated_at ?? new Date().toISOString(),
    };
  } catch (err) {
    devWarn("portfolio-actions", "Error guardando portafolio", {
      detail: err instanceof Error ? err.message : String(err),
    });
    const rawMsg = (err instanceof Error ? err.message : "").toLowerCase();
    if (rawMsg.includes("ya está en uso")) {
      return {
        ok: false,
        message: "Ese enlace público ya está en uso. Prueba con otro identificador.",
      };
    }
    if (rawMsg.includes("enlace público")) {
      return {
        ok: false,
        message: "El enlace público ingresado no cumple el formato permitido.",
      };
    }
    if (rawMsg.includes("cuenta institucional")) {
      return {
        ok: false,
        message:
          "Necesitas tener tu cuenta institucional @etcandresbello.org verificada para guardar el portafolio.",
      };
    }
    return {
      ok: false,
      message:
        "No fue posible guardar tu portafolio en este momento. Intenta nuevamente.",
    };
  }
}
