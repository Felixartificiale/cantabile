"use client";

import { AuthGate } from "@/components/auth-gate";
import { CerDashboard } from "@/components/cer-dashboard";

export default function HomePage() {
  return (
    <AuthGate>
      {(user) => <CerDashboard currentUser={user} />}
    </AuthGate>
  );
}