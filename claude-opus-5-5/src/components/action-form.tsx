"use client";
import { useActionState } from "react";

type State = { ok?: boolean; error?: string; message?: string };

/** A form bound to a server action that shows its success or error message inline. */
export function ActionForm({
  action,
  children,
  submit,
  className = "space-y-3",
  buttonClass = "btn-primary",
  confirm,
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children?: React.ReactNode;
  submit: string;
  className?: string;
  buttonClass?: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className={buttonClass} disabled={pending}>{pending ? "Saving…" : submit}</button>
        {state.error && <span role="alert" className="text-sm text-red-600">{state.error}</span>}
        {state.message && <span role="status" className="text-sm text-emerald-700">{state.message}</span>}
      </div>
    </form>
  );
}
