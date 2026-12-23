/** An error that is safe to show to the client. */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

export const notFound = (what) => new ApiError(404, 'NOT_FOUND', `${what} not found.`);
