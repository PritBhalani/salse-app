const DEV_FALLBACK_SECRET = 'wholesale_secret_key_2026';

/**
 * Returns the JWT signing secret, enforcing a configured secret in production.
 */
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim()) {
    if (process.env.NODE_ENV === 'production' && secret === DEV_FALLBACK_SECRET) {
      console.warn('⚠️ WARNING: JWT_SECRET is using the default development value in production. Rotate it immediately.');
    }
    return secret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production');
  }

  return DEV_FALLBACK_SECRET;
};
