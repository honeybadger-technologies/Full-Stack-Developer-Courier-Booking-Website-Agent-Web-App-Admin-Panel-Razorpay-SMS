import Link from "next/link";
import { signIn } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <div className="mx-auto max-w-sm">
      <div className="card space-y-5">
        <h1>Sign in</h1>
        {error === "inactive" && <p className="field-error">This account is disabled.</p>}
        <AuthForm
          action={signIn}
          next={next}
          submit="Sign in"
          fields={[
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
          ]}
        />
        <div className="flex justify-between text-sm">
          <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">Create an account</Link>
          <Link href="/forgot" className="link">Forgot password?</Link>
        </div>
      </div>
    </div>
  );
}
