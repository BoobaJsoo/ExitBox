import type { Metadata } from "next";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { locale, status, translator } from "@/lib/locale";
import { Language } from "./ui";
import { signOut } from "./actions";
import { SiteHeader, StorefrontFooter } from "./site-chrome";
import "./styles.css";

export const metadata: Metadata = {
  title: { default: "ExitBox | Leave Light. Live Circular.", template: "%s · ExitBox" },
  description: "AI-assisted campus recommerce. 轻装离校，轻松入住。"
};
export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await locale();
  const t = translator(language);
  const actor = await currentUser();
  const staff = !!actor && actor.role !== "CUSTOMER";
  const main = [
    ["/market", t("商品货架", "Marketplace")],
    ["/sell", t("我要出售", "Sell")],
    ["/planner", t("AI 入住规划师", "Dorm planner")],
    ["/guide", t("服务指南", "How it works")]
  ];
  return <html lang={language}><body>
    <a className="skip" href="#content">{t("跳到正文", "Skip to content")}</a>
    <SiteHeader staff={staff} operations={<header className="site-header ops-header"><div className="wrap header-inner">
      <Link href="/ops" className="wordmark">ExitBox</Link>
      <div className="header-actions">
        {actor && staff && <><span className="ops-identity">{actor.name}　{status(actor.role, language)}</span>
          <Language language={language} />
          <form action={signOut}><button className="button small secondary">{t("退出登录", "Sign out")}</button></form></>}
      </div>
    </div></header>} storefront={<header className="site-header"><div className="wrap header-inner">
      <Link href="/" className="wordmark"><span className="brand-mark" aria-hidden="true">↗</span> ExitBox</Link>
      <nav aria-label={t("主导航", "Main navigation")}>{main.map(([url, name]) => <Link href={url} key={url}>{name}</Link>)}</nav>
      <div className="header-actions">
        <Link href="/cart">{t("购物车", "Cart")}</Link>
        <Link href={actor && actor.role !== "CUSTOMER" ? "/ops" : "/account"} className="desktop-only">
          {actor ? actor.role === "CUSTOMER" ? t("个人中心", "Account") : t("运营后台", "Operations") : t("登录", "Sign in")}
        </Link>
        <Language language={language} />
      </div>
    </div></header>} />
    <main id="content">{children}</main>
    <StorefrontFooter staff={staff}>
    <footer><div className="wrap footer-inner"><div><Link className="wordmark" href="/">ExitBox</Link><p>Leave Light. Live Circular.</p></div>
      <div><Link href="/guide">{t("服务指南与常见问题", "Guide and FAQ")}</Link>
      <p>{t("独立校园循环消费服务，与北京大学无官方隶属关系。", "Independent campus recommerce service with no official affiliation with Peking University.")}</p></div>
    </div></footer>
    <nav className="mobile-nav" aria-label={t("移动端导航", "Mobile navigation")}>{[
      ["/", "⌂", t("首页", "Home")], ["/market", "□", t("选购", "Shop")], ["/sell", "+", t("出售", "Sell")],
      ["/orders", "≡", t("订单", "Orders")], [actor && actor.role !== "CUSTOMER" ? "/ops" : "/account", "◎", t("我的", "Account")]
    ].map(([href, symbol, label]) => <Link href={href} key={href}><span aria-hidden="true">{symbol}</span>{label}</Link>)}</nav>
    </StorefrontFooter>
  </body></html>;
}
