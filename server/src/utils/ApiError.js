class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static validation(message, details = []) {
    return new ApiError(400, 'VALIDATION_ERROR', message, details);
  }
  static invalidUrl(message) {
    return new ApiError(400, 'INVALID_URL', message);
  }
  static invalidJson(message) {
    return new ApiError(400, 'INVALID_JSON', message);
  }
  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'Not allowed') {
    return new ApiError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }
  static conflict(message) {
    return new ApiError(409, 'CONFLICT', message);
  }
  static timeout(message = 'Target did not answer within the time limit') {
    return new ApiError(408, 'TIMEOUT', message);
  }
  static network(message = 'Could not reach the target') {
    return new ApiError(502, 'NETWORK_ERROR', message);
  }
  static server(message = 'Unexpected error') {
    return new ApiError(500, 'SERVER_ERROR', message);
  }
}

module.exports = ApiError;
