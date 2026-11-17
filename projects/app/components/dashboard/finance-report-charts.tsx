"use client"
import { AreaChart, BarChart, DonutChart } from "@mantine/charts"
import {
  Box,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core"
import { useReducedMotion } from "@mantine/hooks"
import { useI18n } from "@/components/locale-provider"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/mantine/primitives"
import type { FinanceSummary } from "@/lib/api/types"
const money = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const amount = new Intl.NumberFormat("id-ID")
const currency = (value: number) => `Rp ${amount.format(value)}`
export function FinanceReportCharts({
  summary,
  section = "main",
}: {
  summary: FinanceSummary
  section?: "main" | "sources"
}) {
  const { t } = useI18n()
  const reducedMotion = useReducedMotion()
  const categoryRows =
    summary.categories.length > 6
      ? [
          ...summary.categories.slice(0, 5),
          {
            category: t("Kategori lainnya", "Other categories"),
            amount: summary.categories
              .slice(5)
              .reduce((sum, row) => sum + row.amount, 0),
          },
        ]
      : summary.categories
  const categoryColors = [
    "green.5",
    "yellow.5",
    "red.5",
    "mint.5",
    "warm.7",
    "satsy.5",
  ]
  const allSources = [...(summary.sources ?? [])]
    .filter((row) => row.income > 0 || row.expense > 0)
    .sort((a, b) => b.expense + b.income - (a.expense + a.income))
  const sourceRows =
    allSources.length > 7
      ? [
          ...allSources.slice(0, 6),
          {
            source: t("Sumber lainnya", "Other sources"),
            income: allSources
              .slice(6)
              .reduce((sum, row) => sum + row.income, 0),
            expense: allSources
              .slice(6)
              .reduce((sum, row) => sum + row.expense, 0),
            count: allSources.slice(6).reduce((sum, row) => sum + row.count, 0),
          },
        ]
      : allSources
  const sourceLabels = sourceRows.map(
    (row) => row.source || t("Belum diisi", "Not specified")
  )

  const series = [
    { name: "income", label: t("Pemasukan", "Income"), color: "green.5" },
    { name: "expense", label: t("Pengeluaran", "Expenses"), color: "red.5" },
    {
      name: "balance",
      label: t("Selisih masuk–keluar", "Income minus expenses"),
      color: "warm.6",
    },
  ]
  if (section === "sources")
    return (
      <Paper withBorder p={{ base: "md", sm: "lg" }}>
        <Title order={2} size="h3">
          {t("Per sumber pembayaran", "By payment source")}
        </Title>
        <Text size="sm" c="dimmed" mt={4}>
          {t(
            "Pemasukan dan pengeluaran menurut sumber pada periode aktif.",
            "Income and spending by source in the selected period."
          )}
        </Text>
        {sourceRows.length ? (
          <>
            <BarChart
              mt="lg"
              h={Math.max(270, sourceRows.length * 55 + 80)}
              data={sourceRows.map((row, index) => ({
                ...row,
                label: sourceLabels[index],
              }))}
              dataKey="label"
              orientation="vertical"
              series={[series[1], series[0]]}
              withLegend
              valueFormatter={currency}
              barProps={{ isAnimationActive: !reducedMotion }}
              yAxisProps={{ width: 100 }}
            />
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} mt="lg">
              {sourceRows.map((row, index) => (
                <Box key={sourceLabels[index]}>
                  <Text size="sm" fw={600}>
                    {sourceLabels[index]}{" "}
                    <Text component="span" size="xs" c="dimmed">
                      ({row.count} {t("transaksi", "transactions")})
                    </Text>
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t("Keluar", "Out")}: {currency(row.expense)} ·{" "}
                    {t("Masuk", "In")}: {currency(row.income)}
                  </Text>
                </Box>
              ))}
            </SimpleGrid>
          </>
        ) : (
          <ChartEmpty />
        )}
      </Paper>
    )
  return (
    <SimpleGrid cols={{ base: 1, xl: 2 }} spacing="lg">
      <Paper withBorder p={{ base: "md", sm: "lg" }} miw={0}>
        <Title order={2} size="h3">
          {t("Arus kas", "Cash flow")}
        </Title>
        <Text size="sm" c="dimmed" mt={4}>
          {t(
            "Pemasukan, pengeluaran, dan selisihnya per periode.",
            "Income, expenses, and their difference by period."
          )}
        </Text>
        {summary.timeline.length ? (
          <AreaChart
            mt="xl"
            h={300}
            data={summary.timeline.map((row) => ({
              ...row,
              label: formatBucket(row.bucket),
              balance: row.income - row.expense,
            }))}
            dataKey="label"
            series={series}
            withLegend
            withDots={false}
            curveType="monotone"
            fillOpacity={0.08}
            valueFormatter={currency}
            yAxisProps={{
              tickFormatter: (value) => `Rp ${money.format(value)}`,
              width: 72,
            }}
            areaProps={{ isAnimationActive: !reducedMotion }}
          />
        ) : (
          <ChartEmpty />
        )}
      </Paper>
      <Paper withBorder p={{ base: "md", sm: "lg" }} miw={0}>
        <Title order={2} size="h3">
          {t("Kategori pengeluaran", "Spending categories")}
        </Title>
        <Text size="sm" c="dimmed" mt={4}>
          {t(
            "Seluruh pengeluaran pada periode aktif.",
            "All spending in this period."
          )}
        </Text>
        {categoryRows.length ? (
          <Stack mt="xl" gap="lg">
            <Group justify="center">
              <DonutChart
                size={180}
                thickness={24}
                strokeWidth={3}
                data={categoryRows.map((row, index) => ({
                  name: row.category,
                  value: row.amount,
                  color: categoryColors[index],
                }))}
                valueFormatter={currency}
                chartLabel={`Rp ${money.format(summary.expense)}`}
                tooltipDataSource="segment"
                pieProps={{ isAnimationActive: !reducedMotion }}
              />
            </Group>
            <Table verticalSpacing="xs">
              <Table.Tbody>
                {categoryRows.map((row, index) => (
                  <Table.Tr key={row.category}>
                    <Table.Td>
                      <Group gap={8} wrap="nowrap">
                        <Box
                          w={8}
                          h={8}
                          bg={categoryColors[index]}
                          style={{ borderRadius: 8, flexShrink: 0 }}
                        />
                        <Text size="xs" tt="capitalize">
                          {row.category}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td ta="right">
                      <Text size="xs">{currency(row.amount)}</Text>
                    </Table.Td>
                    <Table.Td ta="right">
                      <Text size="xs" c="dimmed">
                        {summary.expense
                          ? Math.round((row.amount / summary.expense) * 100)
                          : 0}
                        %
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Stack>
        ) : (
          <ChartEmpty />
        )}
      </Paper>
    </SimpleGrid>
  )
}
function formatBucket(value: string | number) {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(date.getTime())
    ? String(value || "")
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }).format(date)
}
function ChartEmpty() {
  const { t } = useI18n()
  return (
    <Empty className="h-[250px]">
      <EmptyHeader>
        <EmptyTitle>
          {t("Belum ada data pada periode ini.", "No data in this period.")}
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}
