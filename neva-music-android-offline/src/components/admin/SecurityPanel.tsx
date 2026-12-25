"use client";
import { useState, type FormEvent } from "react";
import { call, messageOf } from "@/lib/admin-api";
import { toast } from "@/stores/toast";
import { ConfirmButton, TextField } from "./parts";

export default function SecurityPanel({ onSignedOut }: { onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);

  const change = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { current, next, repeat } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (next.length < 6) return toast("رمز تازه باید دست‌کم شش نویسه باشد.");
    if (next !== repeat) return toast("رمز تازه و تکرارش یکی نیستند.");
    setBusy(true);
    try {
      await call("/api/admin/password", { method: "POST", body: { current, next } });
      form.reset();
      toast("رمز عوض شد. دستگاه‌های دیگر از پنل خارج شدند.");
    } catch (error) {
      toast(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const leaveEverywhere = async () => {
    try {
      await call("/api/admin/logout", { method: "POST", body: { everywhere: true } });
      onSignedOut();
    } catch (error) {
      toast(messageOf(error));
    }
  };

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <form onSubmit={change} className="panel grid gap-4">
        <h2 className="!mb-0">تغییر رمز</h2>
        <TextField label="رمز فعلی" name="current" type="password" dir="ltr" autoComplete="current-password" required />
        <TextField label="رمز تازه" name="next" type="password" dir="ltr" autoComplete="new-password" required />
        <TextField label="تکرار رمز تازه" name="repeat" type="password" dir="ltr" autoComplete="new-password" required />
        <button type="submit" className="btn btn-accent justify-self-start" disabled={busy}>
          تغییر رمز
        </button>
      </form>
      <section className="panel">
        <h2>نشست‌ها</h2>
        <p className="mb-4 leading-8 text-ink-2">هر ورود هفت روز معتبر است. اگر روی دستگاه دیگری وارد شده‌ای، از اینجا همه را ببند.</p>
        <ConfirmButton question="از همه خارج شوم؟" onConfirm={() => void leaveEverywhere()}>
          خروج از همهٔ دستگاه‌ها
        </ConfirmButton>
      </section>
    </div>
  );
}
