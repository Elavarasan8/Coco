import { usePhone } from "./phone";
import { Card, Row, Rows } from "./ui";

export function OwnerInsightCard({ section }: { section: string }) {
  const { t, insights } = usePhone();
  const data = insights[section];
  if (!data) return null;
  const args = data.summary_args as Record<string, string | number>;
  return (
    <Card className={"owner owner-" + section} title={t("owner.insight." + section)} sub={t(data.summary_key, args)}>
      <p className="kicker">{t("owner.sec." + section)}</p>
      <Rows>
        {data.rows.map((row) => (
          <Row key={row.label_key + row.value} title={t(row.label_key)} sub={[row.value]} />
        ))}
      </Rows>
    </Card>
  );
}

export function OwnerInsightRows({ section }: { section: string }) {
  const { t, insights } = usePhone();
  const data = insights[section];
  if (!data?.rows.length) return null;
  return (
    <Rows>
      {data.rows.map((row) => (
        <Row key={row.label_key + row.value} title={t(row.label_key)} sub={[row.value]} />
      ))}
    </Rows>
  );
}