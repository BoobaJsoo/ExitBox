import Link from "next/link";
import { locale, translator } from "@/lib/locale";
import { Input } from "./common";
import { ActionForm } from "@/app/ui";

export async function AuthPage({ register }: { register: boolean }) {
  const language = await locale(), t = translator(language);
  return <section className="wrap narrow page"><div className="panel auth">
    <h1>{register ? t("注册", "Create an account") : t("登录 ExitBox", "Sign in to ExitBox")}</h1>
    <ActionForm command={register ? "register" : "login"} language={language} label={register ? t("创建帐户", "Create account") : t("登录", "Sign in")}>
      {register && <Input name="name" label={t("昵称", "Display name")} required />}
      <label>{t("邮箱", "Email")}<input name="email" type="email" required autoComplete="email" /></label>
      <label>{t("密码", "Password")}<input name="password" type="password" required minLength={10} autoComplete={register ? "new-password" : "current-password"} /></label>
    </ActionForm>
    <p><Link href={register ? "/login" : "/register"}>{register ? t("已有帐户？登录", "Already registered? Sign in") : t("没有帐户？注册", "New here? Create an account")}</Link></p>
  </div></section>;
}
