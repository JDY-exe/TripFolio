
import { useState } from "react";
import { patchToApi } from "../../../utils/api";
import type { AdminModalProps, ApiResponse } from "../types";

export default function ElevateUserModal({ onClose }: AdminModalProps) {
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async () => {
    if (!username.trim()) {
      setError("Please enter a username.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await patchToApi<ApiResponse>(
        "/admin/elevate",
        { username: username.trim() }
      );

      setSuccess(response.message);
    } catch (err: unknown) {
      const message =
        (err as any)?.response?.data?.message ||
        "Unable to elevate user.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 modal-enter"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-md rounded-panel bg-surface-container-high p-6 text-on-surface shadow-raised"
        role="dialog"
        aria-modal="true"
        aria-labelledby="elevate-modal-title"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="Close modal"
          className="absolute right-4 top-3 text-2xl text-on-surface-variant hover:text-on-surface disabled:opacity-50"
        >
          ×
        </button>

        <h2 id="elevate-modal-title" className="text-title mb-2">
          Elevate User
        </h2>

        <p className="text-sm text-on-surface-variant mb-6">
          Grant an existing user administrative privileges.
        </p>

        <label htmlFor="elevate-username" className="block text-label mb-2">
          Username
        </label>

        <input
          id="elevate-username"
          type="text"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Enter username"
          disabled={loading || !!success}
          className="w-full rounded-lg border border-outline-variant bg-surface-container px-4 py-3 text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
        />

        {error && (
          <p role="alert" className="mt-3 text-sm text-error">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="mt-3 text-sm text-primary">
            {success}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-full px-5 py-2.5 text-sm font-medium text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
          >
            Close
          </button>

          {!success && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Elevating..." : "Confirm Elevation"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
