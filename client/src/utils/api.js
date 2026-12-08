export async function apiRequest(path, { method = 'GET', token, body, isFormData = false } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    method,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const firstDetail = payload?.error?.details?.[0]?.message;
    const message =
      firstDetail && payload?.error?.code === 'VALIDATION_ERROR'
        ? firstDetail
        : payload?.error?.message || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.code = payload?.error?.code || 'REQUEST_FAILED';
    err.details = payload?.error?.details;
    err.status = response.status;
    throw err;
  }

  return payload.data;
}
