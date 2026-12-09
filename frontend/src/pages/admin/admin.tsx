
import { useState } from "react";
import { ShieldOff } from 'lucide-react';

import ElevateUserModal from "./components/ElevateUserModal";
import DeleteUserModal from "./components/DeleteUserModal";
import UserPublicTripsModal from "./components/UserPublicTripsModal";

type ModalType = "elevate" | "delete" | 'public-trips' | null;

export default function Admin() {
  const [activeModal, setActiveModal] = useState<ModalType>(null);


  return (
    <div className="min-h-screen bg-surface text-on-surface p-6 md:p-10">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-semibold mb-2">
          Admin Dashboard
        </h1>

        <p className="text-on-surface-variant mb-8">
          Manage TripFolio user accounts and administrative privileges.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="rounded-panel border border-outline-variant bg-surface-container p-6">
            <h2 className="text-title mb-2">
              Elevate User
            </h2>

            <p className="text-on-surface-variant mb-5">
              Grant an existing user administrative privileges.
            </p>

            <button
              type="button"
              onClick={() => setActiveModal("elevate")}
              className="rounded-full bg-primary px-5 py-3 font-medium text-on-primary hover:opacity-90 transition"
            >
              Elevate User
            </button>
          </section>

          <section className="rounded-panel border border-outline-variant bg-surface-container p-6">
            <h2 className="text-title mb-2">
              Delete User
            </h2>

            <p className="text-on-surface-variant mb-5">
              Permanently delete a user and all trips they own.
            </p>

            <button
              type="button"
              onClick={() => setActiveModal("delete")}
              className="rounded-full bg-error px-5 py-3 font-medium text-on-error hover:opacity-90 transition"
            >
              Delete User
            </button>
          </section>
          <section className="rounded-panel border border-outline-variant bg-surface-container p-6">
            <h2 className="text-title mb-2">
              Hide Trip
            </h2>

            <p className="text-on-surface-variant mb-5">
              Search for a user and hide a trip of theirs
            </p>

            <button
              type="button"
              onClick={() => setActiveModal('public-trips')}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 font-medium text-on-primary hover:opacity-90 transition"
            >
              <ShieldOff size={18} />
              Manage Public Trips
            </button>
          </section>
        </div>
      </div>

      {activeModal === "elevate" && (
        <ElevateUserModal
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "delete" && (
        <DeleteUserModal
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === "public-trips" && (
        <UserPublicTripsModal
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
