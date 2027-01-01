import { requestPasswordReset } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <div className="mx-auto max-w-sm">
      <div className="card space-y-5">
        <h1>Reset your password</h1>
        <AuthForm action={requestPasswordReset} submit="Send reset link" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} />
      </div>
    </div>
  );
}
