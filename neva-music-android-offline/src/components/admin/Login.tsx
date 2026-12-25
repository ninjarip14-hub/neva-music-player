"use client";
import { useState, type FormEvent } from "react";
import { call, messageOf } from "@/lib/admin-api";
import { TextField } from "./parts";

export default function Login({ onDone, onLeave }: { onDone: () => void; onLeave: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    if (!password) return setError("رمز را وارد کن.");
    setBusy(true);
    setError("");
    try {
      await call("/api/admin/login", { method: "POST", body: { password } });
      onDone();
    } catch (reason) {
      setError(messageOf(reason));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass mx-auto mt-[14dvh] grid max-w-[380px] gap-5 rounded-[28px] p-7">
      <h1 className="text-2xl font-extrabold">ورود مدیر</h1>
      <TextField
        label="رمز عبور"
        name="password"
        type="password"
        dir="ltr"
        autoFocus
        autoComplete="current-password"
        aria-invalid={error !== ""}
        aria-describedby="login-error"
      />
      <p id="login-error" role="alert" className="-mt-2 text-sm text-[#ffb4ab] empty:hidden">
        {error}
      </p>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-accent flex-1" disabled={busy}>
          {busy ? "در حال بررسی…" : "ورود"}
        </button>
        <button type="button" className="btn" onClick={onLeave}>
          برگشت به پلیر
        </button>
      </div>
    </form>
  );
}
