/** Configuración de sesiones, leída del entorno con valores por defecto razonables. */
export const authConfig = () => ({
  jwtSecret: process.env.JWT_SECRET ?? '',
  /** Vida del access token: 15 minutos. */
  accessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
  /** Vida máxima de una sesión: 12 horas (un día de local). */
  sessionTtlSeconds: Number(process.env.SESSION_TTL_SECONDS ?? 43200),
  bcryptCost: Number(process.env.BCRYPT_COST ?? 10),
  secureCookie: process.env.NODE_ENV === 'production',
});

export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/auth';
