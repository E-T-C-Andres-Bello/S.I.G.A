-- ============================================================================
-- S.I.G.A. — Migración 00026: Retiro del RPC legado de préstamos de biblioteca
-- (100 % DDL pura — cero INSERTs de datos, catálogos ni credenciales)
-- ============================================================================

DROP FUNCTION IF EXISTS public.siga_registrar_prestamo_biblioteca(UUID, UUID, DATE);
NOTIFY pgrst, 'reload schema';
