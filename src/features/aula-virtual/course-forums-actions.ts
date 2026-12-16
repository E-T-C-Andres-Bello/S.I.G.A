"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { CourseForumPostDto, CourseForumTopicDto } from "./teacher-course-types";
import {
  resolveDashboardUserContextOrNull,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { isNeonDatabaseConfigured, querySingleRow, withUserDb } from "@/lib/db/neon";

type ForumResult<T = undefined> = T extends undefined
  ? { ok: true; message?: string } | { ok: false; error: string }
  : { ok: true; data: T; message?: string } | { ok: false; error: string };

const STAFF_ROLES = [
  "docente",
  "coordinador_mencion",
  "subdirector_academico",
  "subdirector_tecnico",
  "direccion",
] as const;

const MEMBER_ROLES = [
  "estudiante",
  "docente",
  "coordinador_mencion",
  "coordinador_formacion_cientifica",
  "coordinador_formacion_general",
  "control_estudios",
  "subdirector_academico",
  "subdirector_tecnico",
  "direccion",
] as const;

const createForumSchema = z.object({
  virtualCourseId: z.string().uuid(),
  courseModuleId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  forumType: z.enum(["announcements", "qa", "general"]).default("general"),
  sectionGroup: z.string().trim().max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).max(500).default(10),
  isVisible: z.boolean().default(true),
  isLocked: z.boolean().default(false),
  courseSlug: z.string().trim().min(1).max(120),
});

const updateForumSchema = createForumSchema
  .omit({ virtualCourseId: true, courseModuleId: true })
  .extend({
    forumId: z.string().uuid(),
  });

const deleteIdSchema = z.object({
  id: z.string().uuid(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createTopicSchema = z.object({
  forumId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(4).max(6000),
  isPinned: z.boolean().default(false),
  courseSlug: z.string().trim().min(1).max(120),
});

const toggleTopicFlagSchema = z.object({
  topicId: z.string().uuid(),
  value: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

const createPostSchema = z.object({
  topicId: z.string().uuid(),
  parentPostId: z.string().uuid().nullable().optional(),
  body: z.string().trim().min(2).max(4000),
  courseSlug: z.string().trim().min(1).max(120),
});

const endorsePostSchema = z.object({
  postId: z.string().uuid(),
  endorsed: z.boolean(),
  courseSlug: z.string().trim().min(1).max(120),
});

async function requireStaff(): Promise<
  { ok: true; profile: DashboardUserProfile } | { ok: false; error: string }
> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };
  const check = assertAuthorizedRole(resolved.profile, [...STAFF_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!check.ok) return { ok: false, error: "Permisos insuficientes para gestionar foros." };
  return { ok: true, profile: resolved.profile };
}

async function requireMember(): Promise<
  { ok: true; profile: DashboardUserProfile } | { ok: false; error: string }
> {
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, error: "Servicio de datos no disponible." };
  }
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) return { ok: false, error: "Sesión institucional requerida." };
  const check = assertAuthorizedRole(resolved.profile, [...MEMBER_ROLES], {
    requireVerifiedWorkspace: true,
  });
  if (!check.ok) {
    return { ok: false, error: "Requiere cuenta institucional verificada para participar en foros." };
  }
  return { ok: true, profile: resolved.profile };
}

function revalidateCourse(courseSlug: string) {
  revalidatePath(`/aula-virtual/${encodeURIComponent(courseSlug)}`);
}

export async function createCourseForumAction(
  input: z.infer<typeof createForumSchema>
): Promise<ForumResult<{ id: string }>> {
  const parsed = createForumSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos del foro inválidos." };
  }
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  const d = parsed.data;
  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_forums (
             virtual_course_id,
             course_module_id,
             title,
             description,
             forum_type,
             section_group,
             sort_order,
             is_visible,
             is_locked,
             created_by
           )
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10::uuid)
           RETURNING id`,
          [
            d.virtualCourseId,
            d.courseModuleId ?? null,
            d.title,
            d.description?.trim() || null,
            d.forumType,
            d.sectionGroup?.trim() || null,
            d.sortOrder,
            d.isVisible,
            d.isLocked,
            auth.profile.internalUserId,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo crear el foro." };
    revalidateCourse(d.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Foro creado en el curso." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el foro.",
    };
  }
}

export async function updateCourseForumAction(
  input: z.infer<typeof updateForumSchema>
): Promise<ForumResult> {
  const parsed = updateForumSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos del foro inválidos." };
  }
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  const d = parsed.data;
  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_forums
              SET title = $2,
                  description = $3,
                  forum_type = $4,
                  section_group = $5,
                  sort_order = $6,
                  is_visible = $7,
                  is_locked = $8
            WHERE id = $1::uuid`,
          [
            d.forumId,
            d.title,
            d.description?.trim() || null,
            d.forumType,
            d.sectionGroup?.trim() || null,
            d.sortOrder,
            d.isVisible,
            d.isLocked,
          ]
        )
    );
    revalidateCourse(d.courseSlug);
    return { ok: true, message: "Foro actualizado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar el foro.",
    };
  }
}

export async function deleteCourseForumAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ForumResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.course_forums WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Foro eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar el foro.",
    };
  }
}

export async function getForumTopicsAction(
  forumId: string
): Promise<ForumResult<CourseForumTopicDto[]>> {
  if (!z.string().uuid().safeParse(forumId).success) {
    return { ok: false, error: "Identificador de foro inválido." };
  }
  const auth = await requireMember();
  if (!auth.ok) return auth;

  try {
    const data = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const topicsRes = await client.query<{
          id: string;
          forum_id: string;
          author_user_id: string;
          author_name: string;
          author_avatar_url: string | null;
          author_is_teacher: boolean;
          title: string;
          body: string;
          is_pinned: boolean;
          is_locked: boolean;
          created_at: string;
          updated_at: string;
        }>(
          `SELECT t.id,
                  t.forum_id,
                  t.author_user_id,
                  TRIM(u.first_name || ' ' || u.last_name) AS author_name,
                  u.avatar_webp_url AS author_avatar_url,
                  (ta.teacher_user_id = t.author_user_id) AS author_is_teacher,
                  t.title,
                  t.body,
                  t.is_pinned,
                  t.is_locked,
                  t.created_at,
                  t.updated_at
             FROM public.course_forum_topics t
             JOIN public.course_forums cf ON cf.id = t.forum_id
             JOIN public.virtual_courses vc ON vc.id = cf.virtual_course_id
             JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
             JOIN public.users u ON u.id = t.author_user_id
            WHERE t.forum_id = $1::uuid
            ORDER BY t.is_pinned DESC, t.updated_at DESC
            LIMIT 80`,
          [forumId]
        );

        const topicIds = topicsRes.rows.map((r) => r.id);
        const postsByTopic = new Map<string, CourseForumPostDto[]>();

        if (topicIds.length > 0) {
          const postsRes = await client.query<{
            id: string;
            topic_id: string;
            author_user_id: string;
            author_name: string;
            author_avatar_url: string | null;
            author_is_teacher: boolean;
            parent_post_id: string | null;
            body: string;
            is_teacher_endorsed: boolean;
            created_at: string;
          }>(
            `SELECT p.id,
                    p.topic_id,
                    p.author_user_id,
                    TRIM(u.first_name || ' ' || u.last_name) AS author_name,
                    u.avatar_webp_url AS author_avatar_url,
                    (ta.teacher_user_id = p.author_user_id) AS author_is_teacher,
                    p.parent_post_id,
                    p.body,
                    p.is_teacher_endorsed,
                    p.created_at
               FROM public.course_forum_posts p
               JOIN public.course_forum_topics t ON t.id = p.topic_id
               JOIN public.course_forums cf ON cf.id = t.forum_id
               JOIN public.virtual_courses vc ON vc.id = cf.virtual_course_id
               JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
               JOIN public.users u ON u.id = p.author_user_id
              WHERE p.topic_id = ANY($1::uuid[])
              ORDER BY p.is_teacher_endorsed DESC, p.created_at ASC`,
            [topicIds]
          );

          for (const p of postsRes.rows) {
            const list = postsByTopic.get(p.topic_id) ?? [];
            list.push({
              id: p.id,
              topicId: p.topic_id,
              authorUserId: p.author_user_id,
              authorName: p.author_name,
              authorAvatarUrl: p.author_avatar_url,
              authorIsTeacher: p.author_is_teacher,
              parentPostId: p.parent_post_id,
              body: p.body,
              isTeacherEndorsed: p.is_teacher_endorsed,
              createdAt: p.created_at,
            });
            postsByTopic.set(p.topic_id, list);
          }
        }

        return topicsRes.rows.map((t): CourseForumTopicDto => {
          const posts = postsByTopic.get(t.id) ?? [];
          return {
            id: t.id,
            forumId: t.forum_id,
            authorUserId: t.author_user_id,
            authorName: t.author_name,
            authorAvatarUrl: t.author_avatar_url,
            authorIsTeacher: t.author_is_teacher,
            title: t.title,
            body: t.body,
            isPinned: t.is_pinned,
            isLocked: t.is_locked,
            postsCount: posts.length,
            createdAt: t.created_at,
            updatedAt: t.updated_at,
            posts,
          };
        });
      }
    );

    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudieron cargar los hilos del foro.",
    };
  }
}

export async function createForumTopicAction(
  input: z.infer<typeof createTopicSchema>
): Promise<ForumResult<{ id: string }>> {
  const parsed = createTopicSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Tema inválido." };
  }
  const auth = await requireMember();
  if (!auth.ok) return auth;

  const isStaff = auth.profile.primaryRole !== "estudiante";
  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_forum_topics (
             forum_id, author_user_id, title, body, is_pinned
           )
           VALUES ($1::uuid, $2::uuid, $3, $4, $5)
           RETURNING id`,
          [
            parsed.data.forumId,
            auth.profile.internalUserId,
            parsed.data.title,
            parsed.data.body,
            isStaff ? parsed.data.isPinned : false,
          ]
        )
    );
    if (!row) return { ok: false, error: "No se pudo publicar el tema en este foro." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Tema publicado en el foro." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No tienes permiso para abrir temas en este espacio.",
    };
  }
}

export async function togglePinForumTopicAction(
  input: z.infer<typeof toggleTopicFlagSchema>
): Promise<ForumResult> {
  const parsed = toggleTopicFlagSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida." };
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_forum_topics SET is_pinned = $2 WHERE id = $1::uuid`,
          [parsed.data.topicId, parsed.data.value]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message: parsed.data.value ? "Tema fijado arriba." : "Tema desfijado.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar el tema.",
    };
  }
}

export async function toggleLockForumTopicAction(
  input: z.infer<typeof toggleTopicFlagSchema>
): Promise<ForumResult> {
  const parsed = toggleTopicFlagSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida." };
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_forum_topics SET is_locked = $2 WHERE id = $1::uuid`,
          [parsed.data.topicId, parsed.data.value]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message: parsed.data.value ? "Tema cerrado a respuestas." : "Tema reabierto.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo actualizar el tema.",
    };
  }
}

export async function deleteForumTopicAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ForumResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireMember();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.course_forum_topics WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Tema eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar el tema.",
    };
  }
}

export async function createForumPostAction(
  input: z.infer<typeof createPostSchema>
): Promise<ForumResult<{ id: string }>> {
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Respuesta inválida." };
  }
  const auth = await requireMember();
  if (!auth.ok) return auth;

  try {
    const row = await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      async (client) => {
        const inserted = await querySingleRow<{ id: string }>(
          client,
          `INSERT INTO public.course_forum_posts (
             topic_id, author_user_id, parent_post_id, body
           )
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4)
           RETURNING id`,
          [
            parsed.data.topicId,
            auth.profile.internalUserId,
            parsed.data.parentPostId ?? null,
            parsed.data.body,
          ]
        );
        if (inserted) {
          await client.query(
            `UPDATE public.course_forum_topics SET updated_at = now() WHERE id = $1::uuid`,
            [parsed.data.topicId]
          );
        }
        return inserted;
      }
    );
    if (!row) return { ok: false, error: "No se pudo publicar tu respuesta." };
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, data: { id: row.id }, message: "Respuesta publicada." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo publicar la respuesta (el tema puede estar cerrado).",
    };
  }
}

export async function toggleEndorseForumPostAction(
  input: z.infer<typeof endorsePostSchema>
): Promise<ForumResult> {
  const parsed = endorsePostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida." };
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(
          `UPDATE public.course_forum_posts SET is_teacher_endorsed = $2 WHERE id = $1::uuid`,
          [parsed.data.postId, parsed.data.endorsed]
        )
    );
    revalidateCourse(parsed.data.courseSlug);
    return {
      ok: true,
      message: parsed.data.endorsed
        ? "Respuesta destacada como orientación oficial."
        : "Marca de respuesta destacada retirada.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo destacar la respuesta.",
    };
  }
}

export async function deleteForumPostAction(
  input: z.infer<typeof deleteIdSchema>
): Promise<ForumResult> {
  const parsed = deleteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identificador inválido." };
  const auth = await requireMember();
  if (!auth.ok) return auth;

  try {
    await withUserDb(
      { authUserId: auth.profile.authUserId, email: auth.profile.authEmail },
      (client) =>
        client.query(`DELETE FROM public.course_forum_posts WHERE id = $1::uuid`, [
          parsed.data.id,
        ])
    );
    revalidateCourse(parsed.data.courseSlug);
    return { ok: true, message: "Respuesta eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo eliminar la respuesta.",
    };
  }
}
