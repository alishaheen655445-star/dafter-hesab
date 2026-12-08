// -----------------------------------------------------------------------------
//  Authentication middleware — verifies the Bearer JWT and attaches req.user.
//  This app has ONE role (the account owner). No authorize() needed for now.
// -----------------------------------------------------------------------------
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/jwt');
const userModel = require('../models/userModel');

/**
 * Reads "Authorization: Bearer <token>", verifies it, and confirms the account
 * still exists before attaching the current user to req.user. A token signed
 * before a database reload (or for a deleted account) is rejected with 401.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Authentication required. Provide a Bearer token.'));
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (_err) {
    // Expired or tampered token — a generic message avoids leaking internals.
    return next(new ApiError(401, 'Invalid or expired token'));
  }

  const user = await userModel.findByIdSafe(payload.sub);
  // IDs restart after schema.sql reloads the database. Binding the token to the
  // account's phone prevents an old token from authenticating a different new
  // account that happens to reuse the same numeric id.
  if (!user || payload.phone !== user.phone) return next(new ApiError(401, 'Invalid or expired token'));

  req.user = { id: user.id, phone: user.phone, name: user.name };
  return next();
});

module.exports = { authenticate };
