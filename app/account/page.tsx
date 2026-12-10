import Link from "next/link";
import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, translator, status } from "@/lib/locale";
import { localDate } from "@/lib/rules";
import { Input, Panel, Empty } from "@/components/common";
import { ActionForm } from "../ui";
import { signOut } from "../actions";

export default async function Account() {
  const [actor, language] = await Promise.all([userRequired(), locale()]);
  const t = translator(language);
  const notifications = await db.notification.findMany({ where: { userId: actor.id }, orderBy: { createdAt: "desc" }, take: 20 });
  return <section className="wrap page"><div className="page-heading"><h1>{t("个人中心", "My account")}</h1>
    <p>{actor.name} · {status(actor.role, language)} {actor.demo && <span className="demo">{t("演示帐户", "Demo account")}</span>}</p>
  </div>
    <div className="actions account-links">{[
      ["/selling", t("我的出售与收益", "Selling and earnings")], ["/orders", t("我的订单", "Orders")], ["/favorites", t("收藏", "Favorites")],
      ["/cart", t("购物车", "Cart")], ["/planner", t("入住规划", "Dorm plans")],
      ...(actor.role === "CUSTOMER" ? [] : [["/ops", t("运营后台", "Operations")]])
    ].map(([url, label]) => <Link className="button secondary" href={url} key={url}>{label}</Link>)}</div>
    <div className="columns">
      <Panel title={t("帐户设置", "Profile settings")}>
        <ActionForm command="profile" language={language} label={t("保存资料", "Save profile")}><Input name="name" label={t("昵称", "Display name")} value={actor.name} required /></ActionForm>
        <p className="meta">{actor.email}</p>
        <form action={signOut}><button className="button secondary small">{t("退出登录", "Sign out")}</button></form>
      </Panel>
      <Panel title={t("通知", "Notifications")}>{notifications.length ? <ul>{notifications.map(n => <li key={n.id}>
        <Link href={(n.code === "clearanceQuote" ? "/sell?service=clearance#" : "/selling#") + n.subjectId}>{status(n.code, language)}</Link> · {localDate(n.createdAt, language)}
      </li>)}</ul> : <Empty language={language} />}</Panel>
    </div>
  </section>;
}
