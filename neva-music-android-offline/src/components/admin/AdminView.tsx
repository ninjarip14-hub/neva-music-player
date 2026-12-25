"use client";
import { useEffect, useState } from "react";
import { call } from "@/lib/admin-api";
import Dashboard from "./Dashboard";
import Login from "./Login";

function leave() {
  window.history.pushState(null, "", window.location.pathname);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export default function AdminView() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    call<{ authed: boolean }>("/api/admin/me")
      .then(({ authed }) => setSignedIn(authed))
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <main className="admin">
      {signedIn === true && <Dashboard onSignedOut={() => setSignedIn(false)} onLeave={leave} />}
      {signedIn === false && <Login onDone={() => setSignedIn(true)} onLeave={leave} />}
    </main>
  );
}
