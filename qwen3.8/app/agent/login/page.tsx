import { LoginForm } from "@/lib/ui/auth";

export default function AgentLogin() {
  return <LoginForm title="Agent sign-in" onDone="/agent" />;
}
